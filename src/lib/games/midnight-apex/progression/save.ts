import {
	CARS,
	getCarById,
	getLiveryById,
	isValidLiveryId,
	LIVERIES,
	resolveCarId
} from '#lib/games/midnight-apex/game/cars.js';
import { DISTRICTS } from '#lib/games/midnight-apex/game/levels.js';
import {
	getUpgradeById,
	getUpgradeTierCost,
	UPGRADES
} from '#lib/games/midnight-apex/game/upgrades.js';
import type {
	LiveryId,
	MidnightApexSaveV1,
	RankGrade
} from '#lib/games/midnight-apex/game/types.js';
import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const MIDNIGHT_APEX_SAVE_SCHEMA_VERSION = 2;
export const MIDNIGHT_APEX_MAX_SCORE = 5_000_000;
export const MIDNIGHT_APEX_MAX_CASH = 5_000_000;

const RANK_ORDER: Readonly<Record<RankGrade, number>> = { C: 1, B: 2, A: 3, S: 4 };

function isRankGrade(raw: unknown): raw is RankGrade {
	return raw === 'S' || raw === 'A' || raw === 'B' || raw === 'C';
}

function boundedInt(raw: unknown, max: number, min = 0): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return min;
	return Math.max(min, Math.min(max, Math.floor(raw)));
}

function boundedFloat(raw: unknown, max: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
	return Math.max(0, Math.min(max, Number(raw.toFixed(2))));
}

export function createDefaultMidnightApexSave(): MidnightApexSaveV1 {
	return {
		schemaVersion: MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
		cash: 0,
		selectedCarId: CARS[0].id,
		selectedLivery: 'default',
		unlockedCarIds: [CARS[0].id],
		unlockedLiveries: ['default'],
		upgradeTiers: {},
		highestStageCleared: 0,
		stageBestRanks: {},
		campaignBestScore: 0,
		endlessBestScore: 0,
		endlessBestKm: 0,
		totalTakedowns: 0,
		settings: {
			screenShake: true,
			defaultCamera: 0
		}
	};
}

export function parseMidnightApexSave(raw: unknown): MidnightApexSaveV1 {
	if (!isPlainRecord(raw)) return createDefaultMidnightApexSave();

	const unlockedCars = new Set<string>([CARS[0].id]);
	if (Array.isArray(raw.unlockedCarIds)) {
		for (const item of raw.unlockedCarIds) {
			if (typeof item === 'string') {
				const resolved = resolveCarId(item);
				if (resolved) unlockedCars.add(resolved);
			}
		}
	}

	const unlockedLiveries = new Set<LiveryId>(['default']);
	if (Array.isArray(raw.unlockedLiveries)) {
		for (const item of raw.unlockedLiveries) {
			if (typeof item === 'string' && isValidLiveryId(item)) unlockedLiveries.add(item);
		}
	}

	const upgradeTiers: Record<string, number> = {};
	if (isPlainRecord(raw.upgradeTiers)) {
		for (const upg of UPGRADES) {
			const tier = boundedInt(raw.upgradeTiers[upg.id], upg.maxTier, 0);
			if (tier > 0) upgradeTiers[upg.id] = tier;
		}
	}

	const stageBestRanks: Record<string, RankGrade> = {};
	if (isPlainRecord(raw.stageBestRanks)) {
		for (const d of DISTRICTS) {
			const grade = raw.stageBestRanks[d.id];
			if (isRankGrade(grade)) stageBestRanks[d.id] = grade;
		}
	}

	const resolvedSelected =
		typeof raw.selectedCarId === 'string' ? resolveCarId(raw.selectedCarId) : null;
	const selectedCarId =
		resolvedSelected && unlockedCars.has(resolvedSelected) ? resolvedSelected : CARS[0].id;
	const selectedLivery =
		typeof raw.selectedLivery === 'string' &&
		isValidLiveryId(raw.selectedLivery) &&
		unlockedLiveries.has(raw.selectedLivery)
			? raw.selectedLivery
			: 'default';

	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	const rawCam = settingsRaw.defaultCamera;
	const defaultCamera = rawCam === 1 || rawCam === 2 ? rawCam : 0;

	return {
		schemaVersion: MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
		cash: boundedInt(raw.cash, MIDNIGHT_APEX_MAX_CASH),
		selectedCarId,
		selectedLivery,
		unlockedCarIds: CARS.filter((c) => unlockedCars.has(c.id)).map((c) => c.id),
		unlockedLiveries: LIVERIES.filter((l) => unlockedLiveries.has(l.id)).map((l) => l.id),
		upgradeTiers,
		highestStageCleared: boundedInt(raw.highestStageCleared, DISTRICTS.length),
		stageBestRanks,
		campaignBestScore: boundedInt(raw.campaignBestScore, MIDNIGHT_APEX_MAX_SCORE),
		endlessBestScore: boundedInt(raw.endlessBestScore, MIDNIGHT_APEX_MAX_SCORE),
		endlessBestKm: boundedFloat(raw.endlessBestKm, 5000),
		totalTakedowns: boundedInt(raw.totalTakedowns, 100_000),
		settings: {
			screenShake: settingsRaw.screenShake !== false,
			defaultCamera
		}
	};
}

export function mergeMidnightApexSaves(
	local: MidnightApexSaveV1,
	cloud: MidnightApexSaveV1
): MidnightApexSaveV1 {
	const unlockedCars = new Set<string>([
		CARS[0].id,
		...local.unlockedCarIds,
		...cloud.unlockedCarIds
	]);
	const unlockedLiveries = new Set<LiveryId>([
		'default',
		...local.unlockedLiveries,
		...cloud.unlockedLiveries
	]);
	const upgradeTiers: Record<string, number> = {};
	for (const upg of UPGRADES) {
		const tier = Math.max(local.upgradeTiers[upg.id] ?? 0, cloud.upgradeTiers[upg.id] ?? 0);
		if (tier > 0) upgradeTiers[upg.id] = Math.min(upg.maxTier, tier);
	}
	const stageBestRanks: Record<string, RankGrade> = {};
	for (const d of DISTRICTS) {
		const a = local.stageBestRanks[d.id];
		const b = cloud.stageBestRanks[d.id];
		if (a && b) stageBestRanks[d.id] = RANK_ORDER[a] >= RANK_ORDER[b] ? a : b;
		else if (a) stageBestRanks[d.id] = a;
		else if (b) stageBestRanks[d.id] = b;
	}
	return {
		schemaVersion: MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
		cash: Math.max(local.cash, cloud.cash),
		selectedCarId: unlockedCars.has(local.selectedCarId) ? local.selectedCarId : CARS[0].id,
		selectedLivery: unlockedLiveries.has(local.selectedLivery) ? local.selectedLivery : 'default',
		unlockedCarIds: CARS.filter((c) => unlockedCars.has(c.id)).map((c) => c.id),
		unlockedLiveries: LIVERIES.filter((l) => unlockedLiveries.has(l.id)).map((l) => l.id),
		upgradeTiers,
		highestStageCleared: Math.max(local.highestStageCleared, cloud.highestStageCleared),
		stageBestRanks,
		campaignBestScore: Math.max(local.campaignBestScore, cloud.campaignBestScore),
		endlessBestScore: Math.max(local.endlessBestScore, cloud.endlessBestScore),
		endlessBestKm: Math.max(local.endlessBestKm, cloud.endlessBestKm),
		totalTakedowns: Math.max(local.totalTakedowns, cloud.totalTakedowns),
		settings: local.settings
	};
}

export function purchaseCarLocal(
	save: MidnightApexSaveV1,
	carId: string
): { readonly save: MidnightApexSaveV1; readonly cost: number } | null {
	const resolved = resolveCarId(carId);
	if (!resolved || save.unlockedCarIds.includes(resolved)) return null;
	const car = getCarById(resolved);
	if (car.bossUnlockOnly || save.highestStageCleared < car.unlockStage) return null;
	if (save.cash < car.unlockCost) return null;
	return {
		cost: car.unlockCost,
		save: {
			...save,
			cash: save.cash - car.unlockCost,
			unlockedCarIds: [...save.unlockedCarIds, resolved],
			selectedCarId: resolved
		}
	};
}

export function purchaseLiveryLocal(
	save: MidnightApexSaveV1,
	liveryId: LiveryId
): { readonly save: MidnightApexSaveV1; readonly cost: number } | null {
	if (save.unlockedLiveries.includes(liveryId)) return null;
	const liv = getLiveryById(liveryId);
	if (save.cash < liv.cost) return null;
	return {
		cost: liv.cost,
		save: {
			...save,
			cash: save.cash - liv.cost,
			unlockedLiveries: [...save.unlockedLiveries, liveryId],
			selectedLivery: liveryId
		}
	};
}

export function purchaseUpgradeLocal(
	save: MidnightApexSaveV1,
	upgradeId: string
): { readonly save: MidnightApexSaveV1; readonly cost: number } | null {
	const upg = getUpgradeById(upgradeId);
	if (!upg) return null;
	const current = save.upgradeTiers[upgradeId] ?? 0;
	const cost = getUpgradeTierCost(upgradeId, current);
	if (cost === null || save.cash < cost) return null;
	return {
		cost,
		save: {
			...save,
			cash: save.cash - cost,
			upgradeTiers: { ...save.upgradeTiers, [upgradeId]: current + 1 }
		}
	};
}

export function extractMidnightApexMetrics(save: MidnightApexSaveV1): UnifiedGameMetrics {
	const top = Math.max(save.campaignBestScore, save.endlessBestScore);
	const stars =
		save.highestStageCleared >= 6 ? 3 : save.highestStageCleared >= 3 ? 2 : top >= 10_000 ? 1 : 0;
	return {
		bestScore: top > 0 ? `${top.toLocaleString('en-US')} pts` : null,
		stars,
		unlockedLevel: Math.min(DISTRICTS.length, save.highestStageCleared + 1),
		plays: save.totalTakedowns,
		lastPlayed: null
	};
}

export function summarizeMidnightApexSave(save: MidnightApexSaveV1): string {
	return save.highestStageCleared > 0 || save.endlessBestScore > 0
		? `Stage ${Math.min(DISTRICTS.length, save.highestStageCleared + 1)}/6 · ${save.unlockedCarIds.length}/${CARS.length} cars`
		: 'Neon Harbor ready';
}

export const midnightApexSaveDescriptor: GameSaveDescriptor<MidnightApexSaveV1> = {
	slug: 'midnight-apex',
	schemaVersion: MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultMidnightApexSave,
	parse: parseMidnightApexSave,
	merge: mergeMidnightApexSaves,
	summarize: summarizeMidnightApexSave,
	extractMetrics: extractMidnightApexMetrics
};
