import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import { MIN_MS_PER_TURN, STARTING_BALLS } from '#lib/games/ricochet-breaker/game/constants.js';
import {
	extractRicochetMetrics,
	mergeRicochetSaves,
	parseRicochetSave,
	RICOCHET_SAVE_SCHEMA_VERSION,
	ricochetBreakerSaveDescriptor
} from '#lib/games/ricochet-breaker/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	if (raw.boardKey !== 'endless') return null;
	if (typeof raw.value !== 'number' || !Number.isFinite(raw.value) || raw.value < 0) return null;
	const score = Math.floor(raw.value);
	const meta = isPlainRecord(raw.meta) ? raw.meta : {};
	const turnRaw = typeof meta.turn === 'number' && Number.isFinite(meta.turn) ? meta.turn : 0;
	const turn = Math.floor(turnRaw);
	if (turn < 1 || turn > 1000) return null;

	const maxBallsRaw =
		typeof meta.maxBalls === 'number' && Number.isFinite(meta.maxBalls)
			? meta.maxBalls
			: STARTING_BALLS;
	const maxBalls = Math.floor(maxBallsRaw);
	if (maxBalls < STARTING_BALLS || maxBalls > STARTING_BALLS + turn * 2 + 5) return null;

	const bricksRaw =
		typeof meta.bricksBroken === 'number' && Number.isFinite(meta.bricksBroken)
			? meta.bricksBroken
			: 0;
	const bricksBroken = Math.max(0, Math.min(turn * 7, Math.floor(bricksRaw)));
	// Conservative sanity ceiling matching scaling HP + bomb/laser/all-clear bonuses
	const maxPlausibleScore = turn * turn * 32 + turn * 180 + 500;
	if (score > maxPlausibleScore) return null;

	const medal = turn >= 40 ? 'gold' : turn >= 20 ? 'silver' : turn >= 10 ? 'bronze' : 'none';
	return {
		boardKey: 'endless',
		direction: 'desc',
		value: score,
		formattedValue: `T${turn} · ${score}`,
		pointsEarned: Math.min(200, turn * 4),
		meta: { turn, maxBalls, bricksBroken, medal }
	};
}

export const ricochetBreakerServerPlugin: GameServerPlugin = {
	slug: 'ricochet-breaker',
	schemaVersion: RICOCHET_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseRicochetSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: ricochetBreakerSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeRicochetSaves(parseRicochetSave(incoming), parseRicochetSave(existing));
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: ricochetBreakerSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractRicochetMetrics(parseRicochetSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		const turn = typeof validated.meta.turn === 'number' ? validated.meta.turn : 1;
		return Math.max(700, Math.floor(Math.max(0, turn - 1) * MIN_MS_PER_TURN));
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		for (const s of scores) {
			const turn = typeof s.meta.turn === 'number' ? s.meta.turn : 0;
			arcadePoints += Math.min(220, turn * 4);
		}
		return { arcadePoints, raceWins: 0 };
	}
};
