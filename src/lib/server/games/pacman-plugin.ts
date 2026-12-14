import { PACMAN_TOTAL_PELLETS } from '#lib/games/pacman/game/maze.js';
import {
	computeMaxScoreThroughLevel,
	computeMinPacmanRunMs,
	evaluatePacmanMedal,
	formatPacmanScore,
	PACMAN_MAX_SCORE
} from '#lib/games/pacman/game/rules.js';
import type { PacmanMedal } from '#lib/games/pacman/game/types.js';
import {
	extractPacmanMetrics,
	mergePacmanSave,
	PACMAN_SAVE_SCHEMA_VERSION,
	type PacmanSave,
	pacmanSaveDescriptor,
	parsePacmanSave
} from '#lib/games/pacman/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

function envelope(state: PacmanSave) {
	return {
		state: state as unknown as Record<string, unknown>,
		resumeSummary: pacmanSaveDescriptor.summarize(state)
	};
}

function medalPoints(medal: PacmanMedal): number {
	if (medal === 'gold') return 100;
	if (medal === 'silver') return 60;
	if (medal === 'bronze') return 30;
	return 10;
}

function reconcilePacmanRecords(
	incomingRaw: Record<string, unknown>,
	existingRaw: Record<string, unknown> | null,
	scores: readonly GameScoreDoc[]
): PacmanSave {
	const incoming = parsePacmanSave(incomingRaw);
	const existing = existingRaw ? parsePacmanSave(existingRaw) : null;

	let verifiedHigh = existing?.highScore ?? 0;
	let verifiedBestLevel = existing?.bestLevel ?? 1;
	for (const row of scores) {
		if (row.boardKey !== 'classic') continue;
		if (row.value > verifiedHigh && row.value <= PACMAN_MAX_SCORE) {
			verifiedHigh = row.value;
		}
		const lvl = row.meta.level;
		if (typeof lvl === 'number' && Number.isInteger(lvl) && lvl >= 1 && lvl <= 255) {
			verifiedBestLevel = Math.max(verifiedBestLevel, lvl);
		}
	}

	return {
		schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
		highScore: verifiedHigh,
		bestLevel: verifiedBestLevel,
		totalDotsEaten: Math.max(incoming.totalDotsEaten, existing?.totalDotsEaten ?? 0),
		totalGhostsEaten: Math.max(incoming.totalGhostsEaten, existing?.totalGhostsEaten ?? 0),
		gamesPlayed: Math.max(incoming.gamesPlayed, existing?.gamesPlayed ?? 0),
		muted: incoming.muted,
		showAiDebug: incoming.showAiDebug
	};
}

export const pacmanServerPlugin: GameServerPlugin = {
	slug: 'pacman',
	schemaVersion: PACMAN_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		return envelope(parsePacmanSave(raw));
	},

	mergeStates(incoming, existing) {
		return envelope(mergePacmanSave(parsePacmanSave(incoming), parsePacmanSave(existing)));
	},

	reconcileState(incoming, existing, scores) {
		return envelope(reconcilePacmanRecords(incoming, existing, scores));
	},

	extractMetrics(state) {
		return extractPacmanMetrics(parsePacmanSave(state));
	},

	validateScore(raw: unknown): ValidatedScoreInput | null {
		if (!isPlainRecord(raw) || !isPlainRecord(raw.meta)) return null;
		if (raw.boardKey !== 'classic' || raw.meta.mode !== 'classic') return null;

		const score = raw.value;
		const { level, dotsEaten, ghostsEaten, fruitsEaten } = raw.meta;
		if (
			typeof score !== 'number' ||
			!Number.isInteger(score) ||
			score < 10 ||
			score > PACMAN_MAX_SCORE ||
			score % 10 !== 0
		) {
			return null;
		}
		if (
			typeof level !== 'number' ||
			!Number.isInteger(level) ||
			level < 1 ||
			level > 255 ||
			typeof dotsEaten !== 'number' ||
			!Number.isInteger(dotsEaten) ||
			dotsEaten < 1 ||
			dotsEaten > level * PACMAN_TOTAL_PELLETS ||
			typeof ghostsEaten !== 'number' ||
			!Number.isInteger(ghostsEaten) ||
			ghostsEaten < 0 ||
			ghostsEaten > level * 16 ||
			typeof fruitsEaten !== 'number' ||
			!Number.isInteger(fruitsEaten) ||
			fruitsEaten < 0 ||
			fruitsEaten > level * 2
		) {
			return null;
		}

		const maxPossible = computeMaxScoreThroughLevel(level, dotsEaten, ghostsEaten, fruitsEaten);
		if (score > maxPossible) return null;

		const medal = evaluatePacmanMedal(score);
		return {
			boardKey: 'classic',
			direction: 'desc',
			value: score,
			formattedValue: formatPacmanScore(score),
			pointsEarned: medalPoints(medal),
			meta: {
				mode: 'classic',
				level,
				dotsEaten,
				ghostsEaten,
				fruitsEaten,
				medal
			}
		};
	},

	getMinRunDurationMs(validated) {
		const level = typeof validated.meta.level === 'number' ? validated.meta.level : 1;
		const dotsEaten = typeof validated.meta.dotsEaten === 'number' ? validated.meta.dotsEaten : 1;
		const ghostsEaten =
			typeof validated.meta.ghostsEaten === 'number' ? validated.meta.ghostsEaten : 0;
		return computeMinPacmanRunMs({ level, dotsEaten, ghostsEaten });
	},

	computeRankingContribution(scores: readonly GameScoreDoc[]) {
		let bestScore = 0;
		for (const row of scores) {
			if (row.boardKey !== 'classic') continue;
			if (row.value > bestScore && row.value <= PACMAN_MAX_SCORE) {
				bestScore = row.value;
			}
		}
		if (bestScore <= 0) return { arcadePoints: 0 };
		const medal = evaluatePacmanMedal(bestScore);
		return {
			arcadePoints: medalPoints(medal),
			goldMedals: medal === 'gold' ? 1 : 0,
			silverMedals: medal === 'silver' ? 1 : 0,
			bronzeMedals: medal === 'bronze' ? 1 : 0
		};
	}
};
