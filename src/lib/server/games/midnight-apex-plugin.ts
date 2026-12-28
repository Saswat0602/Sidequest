import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { PurchaseRequest } from '#lib/platform/progression/economy.js';
import {
	CARS,
	getCarById,
	isValidLiveryId,
	resolveCarId
} from '#lib/games/midnight-apex/game/cars.js';
import { getUpgradeById } from '#lib/games/midnight-apex/game/upgrades.js';
import {
	extractMidnightApexMetrics,
	mergeMidnightApexSaves,
	MIDNIGHT_APEX_MAX_CASH,
	MIDNIGHT_APEX_MAX_SCORE,
	MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
	midnightApexSaveDescriptor,
	parseMidnightApexSave,
	purchaseCarLocal,
	purchaseLiveryLocal,
	purchaseUpgradeLocal
} from '#lib/games/midnight-apex/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function boundedInt(raw: unknown, min: number, max: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return min;
	return Math.max(min, Math.min(max, Math.floor(raw)));
}

function getMinDurationForRun(boardKey: 'campaign' | 'endless', stage: number): number {
	return boardKey === 'campaign' ? Math.max(4_000, stage * 3_500) : 3_000;
}

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	if (raw.boardKey !== 'campaign' && raw.boardKey !== 'endless') return null;
	if (
		typeof raw.value !== 'number' ||
		!Number.isFinite(raw.value) ||
		raw.value < 0 ||
		raw.value > MIDNIGHT_APEX_MAX_SCORE
	) {
		return null;
	}
	const score = Math.floor(raw.value);
	const meta = isPlainRecord(raw.meta) ? raw.meta : {};
	const mode = raw.boardKey;
	const stage = boundedInt(meta.stage, 1, 6);
	const durationMs = boundedInt(meta.durationMs, 0, 3_600_000);
	if (durationMs < getMinDurationForRun(mode, stage)) return null;

	const takedowns = boundedInt(meta.takedowns, 0, 200);
	const nearMisses = boundedInt(meta.nearMisses, 0, 500);
	const topSpeed = boundedInt(meta.topSpeed, 100, 680);
	const distanceKm =
		typeof meta.distanceKm === 'number' && Number.isFinite(meta.distanceKm)
			? Math.max(0, Math.min(500, Number(meta.distanceKm.toFixed(2))))
			: 0;
	// Conservative plausibility ceiling accounting for Speed + Combo + Frenzy ×2 + Takedowns + Rank bonus
	const seconds = Math.max(1, durationMs / 1000);
	const maxPlausible = Math.round(
		seconds * 2600 + nearMisses * 22_000 + takedowns * 14_000 + 35_000
	);
	if (score > maxPlausible) return null;

	const carId = (typeof meta.carId === 'string' ? resolveCarId(meta.carId) : null) ?? CARS[0].id;
	const rank = meta.rank === 'S' || meta.rank === 'A' || meta.rank === 'B' ? meta.rank : 'C';

	return {
		boardKey: mode,
		direction: 'desc',
		value: score,
		formattedValue: `${score.toLocaleString('en-US')} pts`,
		pointsEarned: Math.min(280, Math.floor(score / 350) + takedowns * 10 + stage * 6),
		meta: { stage, distanceKm, topSpeed, takedowns, nearMisses, carId, rank }
	};
}

export const midnightApexServerPlugin: GameServerPlugin = {
	slug: 'midnight-apex',
	schemaVersion: MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseMidnightApexSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: midnightApexSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeMidnightApexSaves(
			parseMidnightApexSave(incoming),
			parseMidnightApexSave(existing)
		);
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: midnightApexSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractMidnightApexMetrics(parseMidnightApexSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		const stage = typeof validated.meta.stage === 'number' ? validated.meta.stage : 1;
		const mode = validated.boardKey === 'endless' ? 'endless' : 'campaign';
		return getMinDurationForRun(mode, stage);
	},

	computeAndApplyRunReward(validated, state) {
		const current = parseMidnightApexSave(state);
		const takedowns = typeof validated.meta.takedowns === 'number' ? validated.meta.takedowns : 0;
		const nearMisses =
			typeof validated.meta.nearMisses === 'number' ? validated.meta.nearMisses : 0;
		const distanceKm =
			typeof validated.meta.distanceKm === 'number' ? validated.meta.distanceKm : 0;
		const coinsEarned = Math.min(25_000, Math.floor(validated.value / 12) + takedowns * 350);
		const xpEarned = Math.min(400, Math.floor(validated.value / 250) + nearMisses * 5);
		const nextCash = Math.min(MIDNIGHT_APEX_MAX_CASH, current.cash + coinsEarned);
		const nextState = {
			...current,
			cash: nextCash,
			totalTakedowns: current.totalTakedowns + takedowns,
			campaignBestScore:
				validated.boardKey === 'campaign'
					? Math.max(current.campaignBestScore, validated.value)
					: current.campaignBestScore,
			endlessBestScore:
				validated.boardKey === 'endless'
					? Math.max(current.endlessBestScore, validated.value)
					: current.endlessBestScore,
			endlessBestKm:
				validated.boardKey === 'endless'
					? Math.max(current.endlessBestKm, distanceKm)
					: current.endlessBestKm
		};
		return {
			state: nextState as unknown as Record<string, unknown>,
			resumeSummary: midnightApexSaveDescriptor.summarize(nextState),
			summary: {
				xpEarned,
				coinsEarned,
				previousLevel: 1,
				newLevel: 1,
				leveledUp: false,
				wallet: {
					xp: 0,
					level: 1,
					coins: nextCash,
					lifetimeCoins: nextCash
				},
				unlockedMilestones: []
			}
		};
	},

	validatePurchase(state: Record<string, unknown>, request: PurchaseRequest, _now: Date) {
		void _now;
		const current = parseMidnightApexSave(state);
		if (request.kind === 'upgrade' && getUpgradeById(request.itemId)) {
			const res = purchaseUpgradeLocal(current, request.itemId);
			if (!res) {
				return { ok: false, status: 400, error: 'Cannot purchase upgrade.' };
			}
			return {
				ok: true,
				duplicate: false,
				coinsSpent: res.cost,
				wallet: {
					xp: 0,
					level: 1,
					coins: res.save.cash,
					lifetimeCoins: res.save.cash + res.cost,
					recentPurchaseIds: [request.purchaseId]
				},
				state: res.save as unknown as Record<string, unknown>,
				resumeSummary: midnightApexSaveDescriptor.summarize(res.save)
			};
		}

		const requestedCarId = request.kind === 'item' ? resolveCarId(request.itemId) : null;
		if (request.kind === 'item' && requestedCarId) {
			const car = getCarById(requestedCarId);
			if (current.unlockedCarIds.includes(car.id)) {
				return { ok: false, status: 409, error: 'Car already owned.' };
			}
			const res = purchaseCarLocal(current, car.id);
			if (!res) {
				return { ok: false, status: 400, error: 'Car locked or insufficient cash.' };
			}
			return {
				ok: true,
				duplicate: false,
				coinsSpent: res.cost,
				wallet: {
					xp: 0,
					level: 1,
					coins: res.save.cash,
					lifetimeCoins: res.save.cash + res.cost,
					recentPurchaseIds: [request.purchaseId]
				},
				state: res.save as unknown as Record<string, unknown>,
				resumeSummary: midnightApexSaveDescriptor.summarize(res.save)
			};
		}

		if (request.kind === 'item' && isValidLiveryId(request.itemId)) {
			if (current.unlockedLiveries.includes(request.itemId)) {
				return { ok: false, status: 409, error: 'Livery already owned.' };
			}
			const res = purchaseLiveryLocal(current, request.itemId);
			if (!res) {
				return { ok: false, status: 400, error: 'Insufficient cash for livery.' };
			}
			return {
				ok: true,
				duplicate: false,
				coinsSpent: res.cost,
				wallet: {
					xp: 0,
					level: 1,
					coins: res.save.cash,
					lifetimeCoins: res.save.cash + res.cost,
					recentPurchaseIds: [request.purchaseId]
				},
				state: res.save as unknown as Record<string, unknown>,
				resumeSummary: midnightApexSaveDescriptor.summarize(res.save)
			};
		}

		return { ok: false, status: 400, error: 'Invalid Midnight Apex purchase request.' };
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		for (const s of scores) {
			arcadePoints += Math.min(280, Math.floor(s.value / 450));
		}
		return { arcadePoints, raceWins: 0 };
	}
};
