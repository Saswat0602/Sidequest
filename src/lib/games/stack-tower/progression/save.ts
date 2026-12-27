import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { StackPaletteId } from '#lib/games/stack-tower/game/types.js';

export const STACK_TOWER_SAVE_SCHEMA_VERSION = 1;
const MAX_HEIGHT = 2000;
const MAX_SCORE = 500_000;
const VALID_PALETTES = new Set<StackPaletteId>(['dawn', 'harbor', 'amber', 'nocturne']);

export interface StackTowerSettings {
	readonly shakeEnabled: boolean;
	readonly paletteId: StackPaletteId;
}

export interface StackTowerSaveData {
	readonly schemaVersion: number;
	readonly bestHeightClassic: number;
	readonly bestScoreClassic: number;
	readonly bestHeightRush: number;
	readonly bestScoreRush: number;
	readonly bestCombo: number;
	readonly totalFloors: number;
	readonly totalPerfects: number;
	readonly totalGames: number;
	readonly settings: StackTowerSettings;
}

export function createDefaultStackTowerSave(): StackTowerSaveData {
	return {
		schemaVersion: STACK_TOWER_SAVE_SCHEMA_VERSION,
		bestHeightClassic: 0,
		bestScoreClassic: 0,
		bestHeightRush: 0,
		bestScoreRush: 0,
		bestCombo: 0,
		totalFloors: 0,
		totalPerfects: 0,
		totalGames: 0,
		settings: { shakeEnabled: true, paletteId: 'dawn' }
	};
}

function boundedInt(raw: unknown, max: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
	return Math.max(0, Math.min(max, Math.floor(raw)));
}

export function parseStackTowerSave(raw: unknown): StackTowerSaveData {
	if (!isPlainRecord(raw)) return createDefaultStackTowerSave();
	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	const paletteRaw = typeof settingsRaw.paletteId === 'string' ? settingsRaw.paletteId : 'dawn';
	const paletteId: StackPaletteId = VALID_PALETTES.has(paletteRaw as StackPaletteId)
		? (paletteRaw as StackPaletteId)
		: 'dawn';

	return {
		schemaVersion: STACK_TOWER_SAVE_SCHEMA_VERSION,
		bestHeightClassic: boundedInt(raw.bestHeightClassic, MAX_HEIGHT),
		bestScoreClassic: boundedInt(raw.bestScoreClassic, MAX_SCORE),
		bestHeightRush: boundedInt(raw.bestHeightRush, MAX_HEIGHT),
		bestScoreRush: boundedInt(raw.bestScoreRush, MAX_SCORE),
		bestCombo: boundedInt(raw.bestCombo, MAX_HEIGHT),
		totalFloors: boundedInt(raw.totalFloors, 100_000),
		totalPerfects: boundedInt(raw.totalPerfects, 100_000),
		totalGames: boundedInt(raw.totalGames, 50_000),
		settings: {
			shakeEnabled: settingsRaw.shakeEnabled !== false,
			paletteId
		}
	};
}

export function mergeStackTowerSaves(
	local: StackTowerSaveData,
	cloud: StackTowerSaveData
): StackTowerSaveData {
	return {
		schemaVersion: STACK_TOWER_SAVE_SCHEMA_VERSION,
		bestHeightClassic: Math.max(local.bestHeightClassic, cloud.bestHeightClassic),
		bestScoreClassic: Math.max(local.bestScoreClassic, cloud.bestScoreClassic),
		bestHeightRush: Math.max(local.bestHeightRush, cloud.bestHeightRush),
		bestScoreRush: Math.max(local.bestScoreRush, cloud.bestScoreRush),
		bestCombo: Math.max(local.bestCombo, cloud.bestCombo),
		totalFloors: Math.max(local.totalFloors, cloud.totalFloors),
		totalPerfects: Math.max(local.totalPerfects, cloud.totalPerfects),
		totalGames: Math.max(local.totalGames, cloud.totalGames),
		settings: local.settings
	};
}

export function extractStackTowerMetrics(save: StackTowerSaveData): UnifiedGameMetrics {
	const topHeight = Math.max(save.bestHeightClassic, save.bestHeightRush);
	const stars = topHeight >= 50 ? 3 : topHeight >= 25 ? 2 : topHeight >= 10 ? 1 : 0;
	return {
		bestScore: topHeight > 0 ? `${topHeight}F` : null,
		stars,
		unlockedLevel: 1,
		plays: save.totalGames,
		lastPlayed: null
	};
}

export function summarizeStackTowerSave(save: StackTowerSaveData): string {
	const best = Math.max(save.bestHeightClassic, save.bestHeightRush);
	return best > 0 ? `Best ${best}F · Max combo ×${save.bestCombo}` : 'Ready to stack';
}

export const stackTowerSaveDescriptor: GameSaveDescriptor<StackTowerSaveData> = {
	slug: 'stack-tower',
	schemaVersion: STACK_TOWER_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultStackTowerSave,
	parse: parseStackTowerSave,
	merge: mergeStackTowerSaves,
	summarize: summarizeStackTowerSave,
	extractMetrics: extractStackTowerMetrics
};
