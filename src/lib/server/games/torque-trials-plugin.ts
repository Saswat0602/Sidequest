import {
	appendPurchaseId,
	applyRunRewardToWallet,
	isValidPurchaseId,
	spendWalletCoins,
	type PurchaseRequest
} from '#lib/platform/progression/economy.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import { TORQUE_MAX_ENDLESS_METERS } from '#lib/games/torque-trials/game/constants.js';
import {
	computeMaxPlausibleMeters,
	computeMaxPlausibleRunCoins,
	computeMinTorqueRunMs
} from '#lib/games/torque-trials/game/rules.js';
import {
	isTuningPartId,
	TUNING_PART_ORDER,
	TUNING_PART_SPECS
} from '#lib/games/torque-trials/game/tuning-parts.js';
import {
	getUpgradeCost,
	isUpgradeKey,
	MAX_UPGRADE_RANK
} from '#lib/games/torque-trials/game/upgrades.js';
import {
	isVehicleId,
	VEHICLE_ORDER,
	VEHICLE_PROFILES
} from '#lib/games/torque-trials/game/vehicles.js';
import {
	extractTorqueMetrics,
	isTorquePaintId,
	mergeTorqueSaves,
	parseTorqueSave,
	TORQUE_PAINT_ORDER,
	TORQUE_PAINT_SWATCHES,
	TORQUE_SAVE_SCHEMA_VERSION,
	torqueTrialsSaveDescriptor,
	type TorqueSaveData
} from '#lib/games/torque-trials/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function envelope(state: TorqueSaveData) {
	return {
		state: state as unknown as Record<string, unknown>,
		resumeSummary: torqueTrialsSaveDescriptor.summarize(state)
	};
}

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	if (raw.boardKey !== 'endless' && raw.boardKey !== 'campaign') return null;
	if (typeof raw.value !== 'number' || !Number.isFinite(raw.value) || raw.value < 0) return null;
	const value = Math.floor(raw.value);
	const meta = isPlainRecord(raw.meta) ? raw.meta : {};
	const mode = raw.boardKey;
	const stage = Math.max(
		1,
		Math.min(
			14,
			Math.floor(typeof meta.stage === 'number' && Number.isFinite(meta.stage) ? meta.stage : 1)
		)
	);
	const durationMs = Math.max(
		0,
		Math.min(
			3_600_000,
			Math.floor(
				typeof meta.durationMs === 'number' && Number.isFinite(meta.durationMs)
					? meta.durationMs
					: 0
			)
		)
	);
	if (durationMs < computeMinTorqueRunMs(stage - 1, mode)) return null;

	const flips = Math.max(
		0,
		Math.min(
			200,
			Math.floor(typeof meta.flips === 'number' && Number.isFinite(meta.flips) ? meta.flips : 0)
		)
	);
	const rawCoins =
		typeof meta.coins === 'number' && Number.isFinite(meta.coins)
			? Math.max(0, Math.floor(meta.coins))
			: 0;
	const vehicle = isVehicleId(meta.vehicle) ? meta.vehicle : 'buggy_mk1';

	if (mode === 'endless') {
		if (value > TORQUE_MAX_ENDLESS_METERS || value > computeMaxPlausibleMeters(durationMs)) {
			return null;
		}
		const maxCoins = computeMaxPlausibleRunCoins(durationMs, value, flips);
		return {
			boardKey: 'endless',
			direction: 'desc',
			value,
			formattedValue: `${value}m`,
			pointsEarned: Math.min(280, Math.floor(value / 5) + flips * 5),
			meta: { stage, flips, coins: Math.min(rawCoins, maxCoins), durationMs, vehicle }
		};
	}

	const stars = Math.max(
		1,
		Math.min(
			3,
			Math.floor(typeof meta.stars === 'number' && Number.isFinite(meta.stars) ? meta.stars : 1)
		)
	);
	if (value > 35_000) return null;
	const maxCoins = computeMaxPlausibleRunCoins(durationMs, 1_450, flips);
	return {
		boardKey: 'campaign',
		direction: 'desc',
		value,
		formattedValue: `${stars}★ · ${(durationMs / 1000).toFixed(2)}s`,
		pointsEarned: stars * 25 + flips * 5,
		meta: { stage, stars, flips, coins: Math.min(rawCoins, maxCoins), durationMs, vehicle }
	};
}

function validateTorquePurchase(
	currentRaw: Record<string, unknown>,
	req: PurchaseRequest
): ReturnType<NonNullable<GameServerPlugin['validatePurchase']>> {
	if (!isValidPurchaseId(req.purchaseId)) {
		return { ok: false, status: 400, error: 'Invalid purchaseId' };
	}
	const current = parseTorqueSave(currentRaw);
	if (current.recentPurchaseIds.includes(req.purchaseId.trim())) {
		return {
			ok: true,
			duplicate: true,
			coinsSpent: 0,
			wallet: current.wallet,
			...envelope(current)
		};
	}

	if (req.kind === 'upgrade') {
		const [vehRaw, keyRaw] = req.itemId.split(':');
		if (!isVehicleId(vehRaw) || !isUpgradeKey(keyRaw)) {
			return { ok: false, status: 400, error: 'Invalid upgrade item' };
		}
		if (!current.unlockedVehicles.includes(vehRaw)) {
			return { ok: false, status: 409, error: 'Vehicle is locked' };
		}
		const rank = current.upgrades[vehRaw][keyRaw];
		const cost = getUpgradeCost(keyRaw, rank);
		if (cost === null || rank >= MAX_UPGRADE_RANK) {
			return { ok: false, status: 409, error: 'Upgrade already at max rank' };
		}
		const nextWallet = spendWalletCoins(current.wallet, cost);
		if (!nextWallet) return { ok: false, status: 409, error: 'Insufficient coins' };
		const nextState: TorqueSaveData = {
			...current,
			wallet: nextWallet,
			upgrades: {
				...current.upgrades,
				[vehRaw]: { ...current.upgrades[vehRaw], [keyRaw]: rank + 1 }
			},
			recentPurchaseIds: appendPurchaseId(current.recentPurchaseIds, req.purchaseId)
		};
		return {
			ok: true,
			duplicate: false,
			coinsSpent: cost,
			wallet: nextWallet,
			...envelope(nextState)
		};
	}

	if (req.kind === 'vehicle') {
		if (!isVehicleId(req.itemId)) {
			return { ok: false, status: 400, error: 'Invalid vehicle id' };
		}
		if (current.unlockedVehicles.includes(req.itemId)) {
			return { ok: false, status: 409, error: 'Vehicle already unlocked' };
		}
		const cost = VEHICLE_PROFILES[req.itemId].unlockCoins;
		const nextWallet = spendWalletCoins(current.wallet, cost);
		if (!nextWallet) return { ok: false, status: 409, error: 'Insufficient coins' };
		const nextUnlocked = VEHICLE_ORDER.filter(
			(id) => id === req.itemId || current.unlockedVehicles.includes(id)
		);
		const nextState: TorqueSaveData = {
			...current,
			wallet: nextWallet,
			unlockedVehicles: nextUnlocked,
			selectedVehicleId: req.itemId,
			recentPurchaseIds: appendPurchaseId(current.recentPurchaseIds, req.purchaseId)
		};
		return {
			ok: true,
			duplicate: false,
			coinsSpent: cost,
			wallet: nextWallet,
			...envelope(nextState)
		};
	}

	if (req.kind === 'part') {
		if (!isTuningPartId(req.itemId)) return { ok: false, status: 400, error: 'Invalid part id' };
		if (current.ownedParts.includes(req.itemId)) {
			return { ok: false, status: 409, error: 'Part already owned' };
		}
		const spec = TUNING_PART_SPECS[req.itemId];
		if (current.gems < spec.costGems) return { ok: false, status: 409, error: 'Insufficient gems' };
		const nextWallet = spendWalletCoins(current.wallet, spec.costCoins);
		if (!nextWallet) return { ok: false, status: 409, error: 'Insufficient coins' };
		const ownedParts = TUNING_PART_ORDER.filter(
			(id) => id === req.itemId || current.ownedParts.includes(id)
		);
		const nextState: TorqueSaveData = {
			...current,
			wallet: nextWallet,
			gems: current.gems - spec.costGems,
			ownedParts,
			recentPurchaseIds: appendPurchaseId(current.recentPurchaseIds, req.purchaseId)
		};
		return {
			ok: true,
			duplicate: false,
			coinsSpent: spec.costCoins,
			wallet: nextWallet,
			...envelope(nextState)
		};
	}

	if (req.kind === 'paint') {
		if (!isTorquePaintId(req.itemId)) return { ok: false, status: 400, error: 'Invalid paint id' };
		if (current.ownedPaints.includes(req.itemId)) {
			return { ok: false, status: 409, error: 'Paint already owned' };
		}
		const cost = TORQUE_PAINT_SWATCHES[req.itemId].costCoins;
		const nextWallet = spendWalletCoins(current.wallet, cost);
		if (!nextWallet) return { ok: false, status: 409, error: 'Insufficient coins' };
		const ownedPaints = TORQUE_PAINT_ORDER.filter(
			(id) => id === req.itemId || current.ownedPaints.includes(id)
		);
		const nextState: TorqueSaveData = {
			...current,
			wallet: nextWallet,
			ownedPaints,
			recentPurchaseIds: appendPurchaseId(current.recentPurchaseIds, req.purchaseId)
		};
		return {
			ok: true,
			duplicate: false,
			coinsSpent: cost,
			wallet: nextWallet,
			...envelope(nextState)
		};
	}

	return { ok: false, status: 400, error: 'Unsupported purchase kind' };
}

export const torqueTrialsServerPlugin: GameServerPlugin = {
	slug: 'torque-trials',
	schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		return envelope(parseTorqueSave(raw));
	},

	mergeStates(incoming, existing) {
		return envelope(mergeTorqueSaves(parseTorqueSave(incoming), parseTorqueSave(existing)));
	},

	extractMetrics(state) {
		return extractTorqueMetrics(parseTorqueSave(state));
	},

	validateScore: validateScoreInput,

	computeAndApplyRunReward(validated, stateRaw) {
		const current = parseTorqueSave(stateRaw);
		const rawCoins =
			typeof validated.meta.coins === 'number' && Number.isFinite(validated.meta.coins)
				? Math.max(0, Math.floor(validated.meta.coins))
				: 0;
		const durationMs =
			typeof validated.meta.durationMs === 'number' && Number.isFinite(validated.meta.durationMs)
				? Math.max(0, Math.floor(validated.meta.durationMs))
				: 0;
		const flips =
			typeof validated.meta.flips === 'number' && Number.isFinite(validated.meta.flips)
				? Math.max(0, Math.floor(validated.meta.flips))
				: 0;
		const meters = validated.boardKey === 'endless' ? validated.value : 1_400;
		const maxCoins = computeMaxPlausibleRunCoins(durationMs, meters, flips);
		const coinsDelta = Math.min(rawCoins, maxCoins);
		const xpDelta = Math.min(400, Math.max(15, validated.pointsEarned * 2));
		const summary = applyRunRewardToWallet(current.wallet, { xpDelta, coinsDelta });
		const nextState: TorqueSaveData = {
			...current,
			wallet: summary.wallet
		};
		return { ...envelope(nextState), summary };
	},

	validatePurchase: validateTorquePurchase,

	getMinRunDurationMs(validated) {
		const stage = typeof validated.meta.stage === 'number' ? validated.meta.stage : 1;
		const mode = validated.boardKey === 'endless' ? 'endless' : 'campaign';
		return computeMinTorqueRunMs(stage - 1, mode);
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		for (const s of scores) {
			if (s.boardKey === 'endless') arcadePoints += Math.min(240, Math.floor(s.value / 6));
			else arcadePoints += Math.min(100, Math.floor(s.value / 350));
		}
		return { arcadePoints, raceWins: 0 };
	}
};
