import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { STARTING_BALLS } from '#lib/games/ricochet-breaker/game/constants.js';

export const RICOCHET_SAVE_SCHEMA_VERSION = 1;

export interface RicochetSettings {
	readonly shakeEnabled: boolean;
}

export interface RicochetSaveData {
	readonly schemaVersion: number;
	readonly bestTurn: number;
	readonly bestScore: number;
	readonly bestMaxBalls: number;
	readonly totalBricksBroken: number;
	readonly totalGames: number;
	readonly settings: RicochetSettings;
}

export function createDefaultRicochetSave(): RicochetSaveData {
	return {
		schemaVersion: RICOCHET_SAVE_SCHEMA_VERSION,
		bestTurn: 0,
		bestScore: 0,
		bestMaxBalls: STARTING_BALLS,
		totalBricksBroken: 0,
		totalGames: 0,
		settings: { shakeEnabled: true }
	};
}

function boundedInt(raw: unknown, max: number, min = 0): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return min;
	return Math.max(min, Math.min(max, Math.floor(raw)));
}

export function parseRicochetSave(raw: unknown): RicochetSaveData {
	if (!isPlainRecord(raw)) return createDefaultRicochetSave();
	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	return {
		schemaVersion: RICOCHET_SAVE_SCHEMA_VERSION,
		bestTurn: boundedInt(raw.bestTurn, 1000),
		bestScore: boundedInt(raw.bestScore, 5_000_000),
		bestMaxBalls: boundedInt(raw.bestMaxBalls, 500, STARTING_BALLS),
		totalBricksBroken: boundedInt(raw.totalBricksBroken, 1_000_000),
		totalGames: boundedInt(raw.totalGames, 50_000),
		settings: { shakeEnabled: settingsRaw.shakeEnabled !== false }
	};
}

export function mergeRicochetSaves(
	local: RicochetSaveData,
	cloud: RicochetSaveData
): RicochetSaveData {
	return {
		schemaVersion: RICOCHET_SAVE_SCHEMA_VERSION,
		bestTurn: Math.max(local.bestTurn, cloud.bestTurn),
		bestScore: Math.max(local.bestScore, cloud.bestScore),
		bestMaxBalls: Math.max(local.bestMaxBalls, cloud.bestMaxBalls),
		totalBricksBroken: Math.max(local.totalBricksBroken, cloud.totalBricksBroken),
		totalGames: Math.max(local.totalGames, cloud.totalGames),
		settings: local.settings
	};
}

export function extractRicochetMetrics(save: RicochetSaveData): UnifiedGameMetrics {
	const stars = save.bestTurn >= 40 ? 3 : save.bestTurn >= 20 ? 2 : save.bestTurn >= 10 ? 1 : 0;
	return {
		bestScore: save.bestTurn > 0 ? `Turn ${save.bestTurn}` : null,
		stars,
		unlockedLevel: 1,
		plays: save.totalGames,
		lastPlayed: null
	};
}

export function summarizeRicochetSave(save: RicochetSaveData): string {
	return save.bestTurn > 0
		? `Best Turn ${save.bestTurn} · ${save.bestScore} pts`
		: 'Ready to launch';
}

export const ricochetBreakerSaveDescriptor: GameSaveDescriptor<RicochetSaveData> = {
	slug: 'ricochet-breaker',
	schemaVersion: RICOCHET_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultRicochetSave,
	parse: parseRicochetSave,
	merge: mergeRicochetSaves,
	summarize: summarizeRicochetSave,
	extractMetrics: extractRicochetMetrics
};
