import {
	appendPurchaseId,
	applyRunRewardToWallet,
	canUnlockItem,
	isValidPurchaseId,
	spendWalletCoins,
	type PurchaseRequest,
	type RunRewardSummary,
	type WalletState
} from '#lib/platform/progression/economy.js';
import type { CarId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';
import {
	CAR_UNLOCK_RULES,
	computeKerbRunReward,
	getGarageUpgradeCost,
	getGarageUpgradeSpec,
	getUtcDayKey,
	KERB_MAX_DRIVER_LEVEL,
	LIVERY_UNLOCK_RULES,
	MAX_GARAGE_UPGRADE_RANK,
	STARTER_CARS,
	STARTER_LIVERIES,
	type KerbRewardInput
} from '#lib/games/kerb-racing/progression/economy.js';
import type {
	CareerSaveData,
	GarageUpgradeTrack
} from '#lib/games/kerb-racing/progression/types.js';

export type KerbPurchaseResult =
	| {
			readonly ok: true;
			readonly duplicate: boolean;
			readonly coinsSpent: number;
			readonly wallet: WalletState;
			readonly save: CareerSaveData;
	  }
	| { readonly ok: false; readonly status: 400 | 409; readonly error: string };

function isGarageTrack(itemId: string): itemId is GarageUpgradeTrack {
	return (
		itemId === 'engine' ||
		itemId === 'aero' ||
		itemId === 'brakes' ||
		itemId === 'tyres' ||
		itemId === 'drs'
	);
}

function isCarId(itemId: string): itemId is CarId {
	return Object.hasOwn(CAR_UNLOCK_RULES, itemId);
}

function isLiveryId(itemId: string): itemId is LiveryId {
	return Object.hasOwn(LIVERY_UNLOCK_RULES, itemId);
}

function unlockError(reason: string): string {
	if (reason === 'already_unlocked') return 'Item is already unlocked.';
	if (reason === 'level_too_low') return 'Driver level is too low.';
	if (reason === 'insufficient_coins') return 'Not enough Credits.';
	return 'Unlock requirement not met.';
}

export function applyKerbPurchase(
	save: CareerSaveData,
	request: PurchaseRequest
): KerbPurchaseResult {
	if (!isValidPurchaseId(request.purchaseId)) {
		return { ok: false, status: 400, error: 'Invalid purchase identifier.' };
	}
	const purchaseId = request.purchaseId.trim();
	if (save.recentPurchaseIds.includes(purchaseId)) {
		return { ok: true, duplicate: true, coinsSpent: 0, wallet: save.wallet, save };
	}
	const nextIds = appendPurchaseId(save.recentPurchaseIds, purchaseId);

	if (request.kind === 'car') {
		if (!isCarId(request.itemId)) return { ok: false, status: 400, error: 'Unknown car.' };
		const rule = CAR_UNLOCK_RULES[request.itemId];
		const check = canUnlockItem({
			requirement: rule,
			wallet: save.wallet,
			alreadyUnlocked: save.unlockedCars.includes(request.itemId)
		});
		if (!check.ok) return { ok: false, status: 409, error: unlockError(check.reason) };
		const wallet = spendWalletCoins(save.wallet, rule.coinCost);
		if (!wallet) return { ok: false, status: 409, error: 'Not enough Credits.' };
		return {
			ok: true,
			duplicate: false,
			coinsSpent: rule.coinCost,
			wallet,
			save: {
				...save,
				wallet,
				unlockedCars: [...save.unlockedCars, request.itemId],
				selectedCarId: request.itemId,
				recentPurchaseIds: nextIds
			}
		};
	}

	if (request.kind === 'livery') {
		if (!isLiveryId(request.itemId)) return { ok: false, status: 400, error: 'Unknown livery.' };
		const rule = LIVERY_UNLOCK_RULES[request.itemId];
		const check = canUnlockItem({
			requirement: rule,
			wallet: save.wallet,
			alreadyUnlocked: save.unlockedLiveries.includes(request.itemId)
		});
		if (!check.ok) return { ok: false, status: 409, error: unlockError(check.reason) };
		const wallet = spendWalletCoins(save.wallet, rule.coinCost);
		if (!wallet) return { ok: false, status: 409, error: 'Not enough Credits.' };
		return {
			ok: true,
			duplicate: false,
			coinsSpent: rule.coinCost,
			wallet,
			save: {
				...save,
				wallet,
				unlockedLiveries: [...save.unlockedLiveries, request.itemId],
				selectedLiveryId: request.itemId,
				recentPurchaseIds: nextIds
			}
		};
	}

	if (request.kind === 'upgrade') {
		if (!isGarageTrack(request.itemId)) {
			return { ok: false, status: 400, error: 'Unknown upgrade track.' };
		}
		const spec = getGarageUpgradeSpec(request.itemId);
		const currentRank = save.carUpgrades[request.itemId];
		if (currentRank >= Math.min(spec.maxRank, MAX_GARAGE_UPGRADE_RANK)) {
			return { ok: false, status: 409, error: `${spec.label} is already maxed.` };
		}
		const cost = getGarageUpgradeCost(request.itemId, currentRank);
		const wallet = spendWalletCoins(save.wallet, cost);
		if (!wallet) return { ok: false, status: 409, error: 'Not enough Credits.' };
		return {
			ok: true,
			duplicate: false,
			coinsSpent: cost,
			wallet,
			save: {
				...save,
				wallet,
				carUpgrades: { ...save.carUpgrades, [request.itemId]: currentRank + 1 },
				recentPurchaseIds: nextIds
			}
		};
	}

	return { ok: false, status: 400, error: 'Unknown purchase kind.' };
}

export function applyKerbReward(
	save: CareerSaveData,
	input: Omit<KerbRewardInput, 'isFirstWinOfDay' | 'driverLevel'>,
	nowMs = Date.now()
): { readonly save: CareerSaveData; readonly summary: RunRewardSummary } {
	const today = getUtcDayKey(nowMs);
	const isWin = input.kind === 'race-finish' && input.playerPosition === 1;
	const isFirstWinOfDay = isWin && save.lastDailyWinDay !== today;
	const delta = computeKerbRunReward({
		...input,
		isFirstWinOfDay,
		driverLevel: save.wallet.level
	});
	const summary = applyRunRewardToWallet(save.wallet, delta, KERB_MAX_DRIVER_LEVEL);
	return {
		summary,
		save: {
			...save,
			wallet: summary.wallet,
			lastDailyWinDay: isFirstWinOfDay ? today : save.lastDailyWinDay
		}
	};
}

export function grandfatherLegacyKerbSave(save: CareerSaveData): CareerSaveData {
	if (save.grandfatheredLegacy) return save;
	let medalCount = 0;
	for (const rec of Object.values(save.records)) {
		if (rec.medal !== 'none') medalCount += 1;
	}
	const cars = new Set<CarId>([...STARTER_CARS, ...save.unlockedCars]);
	if (medalCount >= 2 || save.selectedCarId === 'drift') cars.add('drift');
	if (medalCount >= 4 || save.selectedCarId === 'v10') cars.add('v10');
	const liveries = new Set<LiveryId>([...STARTER_LIVERIES, ...save.unlockedLiveries]);
	return {
		...save,
		unlockedCars: [...cars],
		unlockedLiveries: [...liveries],
		grandfatheredLegacy: true
	};
}
