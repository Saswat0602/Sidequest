import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { BLADE_ORDER, BLADE_PROFILES, isBladeId } from '#lib/games/flip-slice/game/blades.js';
import { FLIP_SLICE_MAX_SCORE } from '#lib/games/flip-slice/game/constants.js';
import { FLIP_SLICE_CAMPAIGN_STAGE_COUNT } from '#lib/games/flip-slice/game/stages.js';
import type { BladeId } from '#lib/games/flip-slice/game/types.js';

export const FLIP_SLICE_SAVE_SCHEMA_VERSION = 1;

export interface FlipSliceSettings {
	readonly musicVol: number;
	readonly sfxVol: number;
	readonly screenShake: boolean;
}

export interface FlipSliceSaveV1 {
	readonly schemaVersion: number;
	readonly coins: number;
	readonly highestStage: number;
	readonly bestScore: number;
	readonly totalRuns: number;
	readonly equippedBlade: BladeId;
	readonly unlockedBlades: readonly BladeId[];
	readonly settings: FlipSliceSettings;
}

export function createDefaultFlipSliceSave(): FlipSliceSaveV1 {
	return {
		schemaVersion: FLIP_SLICE_SAVE_SCHEMA_VERSION,
		coins: 0,
		highestStage: 0,
		bestScore: 0,
		totalRuns: 0,
		equippedBlade: 'tactical_tanto',
		unlockedBlades: ['tactical_tanto'],
		settings: { musicVol: 0.7, sfxVol: 0.8, screenShake: true }
	};
}

function boundedInt(raw: unknown, max: number, min = 0): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return min;
	return Math.max(min, Math.min(max, Math.floor(raw)));
}

function boundedUnit(raw: unknown, fallback: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
	return Math.max(0, Math.min(1, raw));
}

export function parseFlipSliceSave(raw: unknown): FlipSliceSaveV1 {
	if (!isPlainRecord(raw)) return createDefaultFlipSliceSave();
	const unlockedSet = new Set<BladeId>(['tactical_tanto']);
	if (Array.isArray(raw.unlockedBlades)) {
		for (const item of raw.unlockedBlades) {
			if (isBladeId(item)) unlockedSet.add(item);
		}
	}
	const equipped: BladeId =
		isBladeId(raw.equippedBlade) && unlockedSet.has(raw.equippedBlade)
			? raw.equippedBlade
			: 'tactical_tanto';
	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	return {
		schemaVersion: FLIP_SLICE_SAVE_SCHEMA_VERSION,
		coins: boundedInt(raw.coins, 500_000),
		highestStage: boundedInt(raw.highestStage, FLIP_SLICE_CAMPAIGN_STAGE_COUNT - 1),
		bestScore: boundedInt(raw.bestScore, FLIP_SLICE_MAX_SCORE),
		totalRuns: boundedInt(raw.totalRuns, 50_000),
		equippedBlade: equipped,
		unlockedBlades: BLADE_ORDER.filter((id) => unlockedSet.has(id)),
		settings: {
			musicVol: boundedUnit(settingsRaw.musicVol, 0.7),
			sfxVol: boundedUnit(settingsRaw.sfxVol, 0.8),
			screenShake: settingsRaw.screenShake !== false
		}
	};
}

export function mergeFlipSliceSaves(
	local: FlipSliceSaveV1,
	cloud: FlipSliceSaveV1
): FlipSliceSaveV1 {
	const unlockedSet = new Set<BladeId>(['tactical_tanto']);
	for (const id of local.unlockedBlades) unlockedSet.add(id);
	for (const id of cloud.unlockedBlades) unlockedSet.add(id);
	const equipped = unlockedSet.has(local.equippedBlade) ? local.equippedBlade : 'tactical_tanto';
	return {
		schemaVersion: FLIP_SLICE_SAVE_SCHEMA_VERSION,
		coins: Math.max(local.coins, cloud.coins),
		highestStage: Math.max(local.highestStage, cloud.highestStage),
		bestScore: Math.max(local.bestScore, cloud.bestScore),
		totalRuns: Math.max(local.totalRuns, cloud.totalRuns),
		equippedBlade: equipped,
		unlockedBlades: BLADE_ORDER.filter((id) => unlockedSet.has(id)),
		settings: local.settings
	};
}

export function purchaseBladeLocal(
	save: FlipSliceSaveV1,
	bladeId: BladeId
): FlipSliceSaveV1 | null {
	if (save.unlockedBlades.includes(bladeId)) return null;
	const spec = BLADE_PROFILES[bladeId];
	if (save.coins < spec.costCoins) return null;
	const nextUnlocked = BLADE_ORDER.filter(
		(id) => id === bladeId || save.unlockedBlades.includes(id)
	);
	return {
		...save,
		coins: save.coins - spec.costCoins,
		unlockedBlades: nextUnlocked,
		equippedBlade: bladeId
	};
}

export function extractFlipSliceMetrics(save: FlipSliceSaveV1): UnifiedGameMetrics {
	const stars =
		save.bestScore >= 18_000 ? 3 : save.bestScore >= 9_000 ? 2 : save.bestScore >= 3_000 ? 1 : 0;
	return {
		bestScore: save.bestScore > 0 ? `${save.bestScore.toLocaleString('en-US')} pts` : null,
		stars,
		unlockedLevel: save.highestStage + 1,
		plays: save.totalRuns,
		lastPlayed: null
	};
}

export function summarizeFlipSliceSave(save: FlipSliceSaveV1): string {
	return save.bestScore > 0
		? `Best ${save.bestScore.toLocaleString('en-US')} · Stage ${save.highestStage + 1}`
		: 'Ready to slice';
}

export const flipSliceSaveDescriptor: GameSaveDescriptor<FlipSliceSaveV1> = {
	slug: 'flip-slice',
	schemaVersion: FLIP_SLICE_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultFlipSliceSave,
	parse: parseFlipSliceSave,
	merge: mergeFlipSliceSaves,
	summarize: summarizeFlipSliceSave,
	extractMetrics: extractFlipSliceMetrics
};
