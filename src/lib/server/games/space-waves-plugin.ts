import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import {
	computeMinClassicRunMs,
	computeMinEndlessRunMs,
	SW_BOARD_CLASSIC,
	SW_BOARD_ENDLESS,
	SW_BOARD_RACE,
	SW_MAX_CLASSIC_PCT,
	SW_MAX_ENDLESS_METERS
} from '#lib/games/space-waves/game/rules.js';
import {
	extractSpaceWavesMetrics,
	mergeSpaceWavesSaves,
	parseSpaceWavesSave,
	SPACE_WAVES_SAVE_SCHEMA_VERSION,
	spaceWavesSaveDescriptor
} from '#lib/games/space-waves/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	const boardKey = typeof raw.boardKey === 'string' ? raw.boardKey : '';
	const value = raw.value;
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;

	const metaRaw = isPlainRecord(raw.meta) ? raw.meta : {};
	// Reject Practice runs on all ranked boards.
	if (metaRaw.mode === 'practice' || metaRaw.practice === true) return null;

	if (boardKey === SW_BOARD_ENDLESS) {
		const meters = Math.floor(value);
		if (meters <= 0 || meters > SW_MAX_ENDLESS_METERS) return null;
		return {
			boardKey,
			direction: 'desc',
			value: meters,
			formattedValue: `${meters}m`,
			pointsEarned: Math.min(200, Math.floor(meters / 10)),
			meta: { mode: 'endless' }
		};
	}

	if (boardKey === SW_BOARD_CLASSIC) {
		const pct = Math.floor(value);
		if (pct <= 0 || pct > SW_MAX_CLASSIC_PCT) return null;
		const levelId =
			typeof metaRaw.levelId === 'string' && /^[a-z0-9_-]{1,32}$/i.test(metaRaw.levelId)
				? metaRaw.levelId
				: 'unknown';
		return {
			boardKey,
			direction: 'desc',
			value: pct,
			formattedValue: `${pct}%`,
			pointsEarned: pct === 100 ? 60 : Math.floor(pct * 0.4),
			meta: { mode: 'classic', levelId, clean: metaRaw.clean === true }
		};
	}

	if (boardKey === SW_BOARD_RACE) {
		const place = Math.floor(value);
		if (place < 1 || place > 6) return null;
		return {
			boardKey,
			direction: 'asc',
			value: place,
			formattedValue: `#${place}`,
			pointsEarned: place === 1 ? 80 : Math.max(10, (7 - place) * 10),
			meta: { mode: 'race' }
		};
	}

	return null;
}

export const spaceWavesServerPlugin: GameServerPlugin = {
	slug: 'space-waves',
	schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseSpaceWavesSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: spaceWavesSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeSpaceWavesSaves(
			parseSpaceWavesSave(incoming),
			parseSpaceWavesSave(existing)
		);
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: spaceWavesSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractSpaceWavesMetrics(parseSpaceWavesSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		if (validated.boardKey === SW_BOARD_ENDLESS) {
			return computeMinEndlessRunMs(validated.value);
		}
		if (validated.boardKey === SW_BOARD_CLASSIC) {
			return computeMinClassicRunMs(validated.value);
		}
		return 1500;
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		let raceWins = 0;
		for (const s of scores) {
			if (s.boardKey === SW_BOARD_ENDLESS) {
				arcadePoints += Math.min(250, Math.floor(s.value / 4));
			} else if (s.boardKey === SW_BOARD_CLASSIC) {
				arcadePoints += Math.min(100, s.value);
			} else if (s.boardKey === SW_BOARD_RACE && s.value === 1) {
				raceWins += 1;
				arcadePoints += 50;
			}
		}
		return { arcadePoints, raceWins };
	}
};
