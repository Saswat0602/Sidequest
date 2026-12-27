import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import { TORQUE_MAX_ENDLESS_METERS } from '#lib/games/torque-trials/game/constants.js';
import {
	computeMaxPlausibleMeters,
	computeMinTorqueRunMs
} from '#lib/games/torque-trials/game/rules.js';
import { isVehicleId } from '#lib/games/torque-trials/game/vehicles.js';
import {
	extractTorqueMetrics,
	mergeTorqueSaves,
	parseTorqueSave,
	TORQUE_SAVE_SCHEMA_VERSION,
	torqueTrialsSaveDescriptor
} from '#lib/games/torque-trials/progression/save.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

function validateScoreInput(raw: unknown): ValidatedScoreInput | null {
	if (!isPlainRecord(raw)) return null;
	if (raw.boardKey !== 'endless' && raw.boardKey !== 'campaign') return null;
	if (typeof raw.value !== 'number' || !Number.isFinite(raw.value) || raw.value < 0) return null;
	const value = Math.floor(raw.value);
	const meta = isPlainRecord(raw.meta) ? raw.meta : {};
	const mode = raw.boardKey;
	const stage = Math.max(
		1,
		Math.min(
			12,
			Math.floor(typeof meta.stage === 'number' && Number.isFinite(meta.stage) ? meta.stage : 1)
		)
	);
	const durationMs = Math.max(
		0,
		Math.min(
			3_600_000,
			Math.floor(
				typeof meta.durationMs === 'number' && Number.isFinite(meta.durationMs)
					? meta.durationMs
					: 0
			)
		)
	);
	if (durationMs < computeMinTorqueRunMs(stage - 1, mode)) return null;

	const flips = Math.max(
		0,
		Math.min(
			200,
			Math.floor(typeof meta.flips === 'number' && Number.isFinite(meta.flips) ? meta.flips : 0)
		)
	);
	const vehicle = isVehicleId(meta.vehicle) ? meta.vehicle : 'buggy_mk1';

	if (mode === 'endless') {
		if (value > TORQUE_MAX_ENDLESS_METERS || value > computeMaxPlausibleMeters(durationMs)) {
			return null;
		}
		return {
			boardKey: 'endless',
			direction: 'desc',
			value,
			formattedValue: `${value}m`,
			pointsEarned: Math.min(240, Math.floor(value / 4) + flips * 5),
			meta: { stage, flips, vehicle }
		};
	}

	const stars = Math.max(
		1,
		Math.min(
			3,
			Math.floor(typeof meta.stars === 'number' && Number.isFinite(meta.stars) ? meta.stars : 1)
		)
	);
	if (value > 35_000) return null;
	return {
		boardKey: 'campaign',
		direction: 'desc',
		value,
		formattedValue: `${stars}★ · ${(durationMs / 1000).toFixed(2)}s`,
		pointsEarned: stars * 25 + flips * 5,
		meta: { stage, stars, flips, vehicle }
	};
}

export const torqueTrialsServerPlugin: GameServerPlugin = {
	slug: 'torque-trials',
	schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
	affectsGlobalRanking: true,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseTorqueSave(raw);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: torqueTrialsSaveDescriptor.summarize(parsed)
		};
	},

	mergeStates(incoming, existing) {
		const merged = mergeTorqueSaves(parseTorqueSave(incoming), parseTorqueSave(existing));
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: torqueTrialsSaveDescriptor.summarize(merged)
		};
	},

	extractMetrics(state) {
		return extractTorqueMetrics(parseTorqueSave(state));
	},

	validateScore: validateScoreInput,

	getMinRunDurationMs(validated) {
		const stage = typeof validated.meta.stage === 'number' ? validated.meta.stage : 1;
		const mode = validated.boardKey === 'endless' ? 'endless' : 'campaign';
		return computeMinTorqueRunMs(stage - 1, mode);
	},

	computeRankingContribution(scores) {
		let arcadePoints = 0;
		for (const s of scores) {
			if (s.boardKey === 'endless') arcadePoints += Math.min(200, Math.floor(s.value / 5));
			else arcadePoints += Math.min(100, Math.floor(s.value / 350));
		}
		return { arcadePoints, raceWins: 0 };
	}
};
