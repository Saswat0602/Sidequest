import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const SPACE_WAVES_SAVE_SCHEMA_VERSION = 1;

export interface SpaceWavesSaveData {
	readonly schemaVersion: number;
	readonly diamonds: number;
	readonly endlessBestMeters: number;
	readonly classicBestPct: Readonly<Record<string, number>>;
	readonly classicCleanClear: Readonly<Record<string, boolean>>;
	readonly unlockedWorlds: readonly string[];
	readonly lastDailySpinUtcDay: string | null;
	readonly reducedFlash: boolean;
}

export function createDefaultSpaceWavesSave(): SpaceWavesSaveData {
	return {
		schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
		diamonds: 0,
		endlessBestMeters: 0,
		classicBestPct: {},
		classicCleanClear: {},
		unlockedWorlds: ['world1', 'world2', 'world3'],
		lastDailySpinUtcDay: null,
		reducedFlash: false
	};
}

export function parseSpaceWavesSave(raw: unknown): SpaceWavesSaveData {
	if (!isPlainRecord(raw)) return createDefaultSpaceWavesSave();
	const endlessBestMeters =
		typeof raw.endlessBestMeters === 'number' && Number.isFinite(raw.endlessBestMeters)
			? Math.max(0, Math.floor(raw.endlessBestMeters))
			: 0;
	const diamonds =
		typeof raw.diamonds === 'number' && Number.isFinite(raw.diamonds)
			? Math.max(0, Math.floor(raw.diamonds))
			: 0;
	return {
		schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
		diamonds,
		endlessBestMeters,
		classicBestPct: {},
		classicCleanClear: {},
		unlockedWorlds: ['world1', 'world2', 'world3'],
		lastDailySpinUtcDay:
			typeof raw.lastDailySpinUtcDay === 'string' ? raw.lastDailySpinUtcDay : null,
		reducedFlash: raw.reducedFlash === true
	};
}

export function mergeSpaceWavesSaves(
	local: SpaceWavesSaveData,
	cloud: SpaceWavesSaveData
): SpaceWavesSaveData {
	return {
		...cloud,
		endlessBestMeters: Math.max(local.endlessBestMeters, cloud.endlessBestMeters),
		reducedFlash: local.reducedFlash
	};
}

export function extractSpaceWavesMetrics(save: SpaceWavesSaveData): UnifiedGameMetrics {
	return {
		bestScore: save.endlessBestMeters > 0 ? `${save.endlessBestMeters}m` : null,
		stars: Object.values(save.classicCleanClear).filter(Boolean).length,
		unlockedLevel: Math.max(1, save.unlockedWorlds.length),
		plays: 0,
		lastPlayed: null
	};
}

export function summarizeSpaceWavesSave(save: SpaceWavesSaveData): string {
	return save.endlessBestMeters > 0
		? `Best ${save.endlessBestMeters}m · ${save.diamonds} ♦`
		: `${save.diamonds} ♦`;
}

export const spaceWavesSaveDescriptor: GameSaveDescriptor<SpaceWavesSaveData> = {
	slug: 'space-waves',
	schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultSpaceWavesSave,
	parse: parseSpaceWavesSave,
	merge: mergeSpaceWavesSaves,
	summarize: summarizeSpaceWavesSave,
	extractMetrics: extractSpaceWavesMetrics
};
