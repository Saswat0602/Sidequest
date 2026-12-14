import {
	evaluatePacmanMedal,
	formatPacmanScore,
	PACMAN_MAX_SCORE
} from '#lib/games/pacman/game/rules.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const PACMAN_SAVE_SCHEMA_VERSION = 1;

export interface PacmanSave {
	readonly schemaVersion: number;
	readonly highScore: number;
	readonly bestLevel: number;
	readonly totalDotsEaten: number;
	readonly totalGhostsEaten: number;
	readonly gamesPlayed: number;
	readonly muted: boolean;
	readonly showAiDebug: boolean;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
	const rounded = Math.floor(raw);
	if (rounded < min) return min;
	if (rounded > max) return max;
	return rounded;
}

export function createDefaultPacmanSave(): PacmanSave {
	return {
		schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
		highScore: 0,
		bestLevel: 1,
		totalDotsEaten: 0,
		totalGhostsEaten: 0,
		gamesPlayed: 0,
		muted: false,
		showAiDebug: false
	};
}

export function parsePacmanSave(raw: unknown): PacmanSave {
	if (!isPlainRecord(raw)) return createDefaultPacmanSave();
	return {
		schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
		highScore: clampInt(raw.highScore, 0, PACMAN_MAX_SCORE, 0),
		bestLevel: clampInt(raw.bestLevel, 1, 255, 1),
		totalDotsEaten: clampInt(raw.totalDotsEaten, 0, 10_000_000, 0),
		totalGhostsEaten: clampInt(raw.totalGhostsEaten, 0, 1_000_000, 0),
		gamesPlayed: clampInt(raw.gamesPlayed, 0, 1_000_000, 0),
		muted: raw.muted === true,
		showAiDebug: raw.showAiDebug === true
	};
}

export function mergePacmanSave(incoming: PacmanSave, existing: PacmanSave): PacmanSave {
	return {
		schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
		highScore: Math.max(incoming.highScore, existing.highScore),
		bestLevel: Math.max(incoming.bestLevel, existing.bestLevel),
		totalDotsEaten: Math.max(incoming.totalDotsEaten, existing.totalDotsEaten),
		totalGhostsEaten: Math.max(incoming.totalGhostsEaten, existing.totalGhostsEaten),
		gamesPlayed: Math.max(incoming.gamesPlayed, existing.gamesPlayed),
		muted: incoming.muted,
		showAiDebug: incoming.showAiDebug
	};
}

export function recordPacmanRun(
	save: PacmanSave,
	run: {
		readonly score: number;
		readonly level: number;
		readonly dotsEaten: number;
		readonly ghostsEaten: number;
	}
): PacmanSave {
	const safeScore = clampInt(run.score, 0, PACMAN_MAX_SCORE, 0);
	const safeLevel = clampInt(run.level, 1, 255, 1);
	const safeDots = clampInt(run.dotsEaten, 0, 100_000, 0);
	const safeGhosts = clampInt(run.ghostsEaten, 0, 10_000, 0);
	return {
		...save,
		schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
		highScore: Math.max(save.highScore, safeScore),
		bestLevel: Math.max(save.bestLevel, safeLevel),
		totalDotsEaten: save.totalDotsEaten + safeDots,
		totalGhostsEaten: save.totalGhostsEaten + safeGhosts,
		gamesPlayed: save.gamesPlayed + 1
	};
}

export function extractPacmanMetrics(
	save: PacmanSave,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	const medal = evaluatePacmanMedal(save.highScore);
	const stars = medal === 'gold' ? 3 : medal === 'silver' ? 2 : medal === 'bronze' ? 1 : 0;
	return {
		bestScore: save.highScore > 0 ? formatPacmanScore(save.highScore) : null,
		stars,
		unlockedLevel: save.bestLevel,
		plays: save.gamesPlayed,
		lastPlayed
	};
}

export const pacmanSaveDescriptor: GameSaveDescriptor<PacmanSave> = {
	slug: 'pacman',
	schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultPacmanSave,
	parse: parsePacmanSave,
	merge: mergePacmanSave,
	summarize: (s) =>
		s.highScore > 0
			? `High ${formatPacmanScore(s.highScore)} · Lvl ${s.bestLevel}`
			: 'Ready to chomp',
	extractMetrics: (s) => extractPacmanMetrics(s)
};

export function createPacmanScoreSubmission(input: {
	readonly score: number;
	readonly level: number;
	readonly dotsEaten: number;
	readonly ghostsEaten: number;
	readonly fruitsEaten: number;
	readonly runToken?: string;
}): GameScoreSubmission {
	const score = clampInt(input.score, 0, PACMAN_MAX_SCORE, 0);
	const level = clampInt(input.level, 1, 255, 1);
	const dotsEaten = clampInt(input.dotsEaten, 0, level * 244, 0);
	const ghostsEaten = clampInt(input.ghostsEaten, 0, level * 16, 0);
	const fruitsEaten = clampInt(input.fruitsEaten, 0, level * 2, 0);
	const medal = evaluatePacmanMedal(score);

	return {
		boardKey: 'classic',
		direction: 'desc',
		value: score,
		formattedValue: formatPacmanScore(score),
		...(input.runToken ? { runToken: input.runToken } : {}),
		meta: {
			mode: 'classic',
			level,
			dotsEaten,
			ghostsEaten,
			fruitsEaten,
			medal
		}
	};
}
