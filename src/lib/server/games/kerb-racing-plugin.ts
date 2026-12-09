import { formatLapTime } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
import { getCarSpec, getLivery } from '#lib/games/kerb-racing/physics/catalog.js';
import {
	higherMedal,
	mergeCareerData,
	evaluateMedal,
	summarizeCareerProgress
} from '#lib/games/kerb-racing/progression/career.js';
import { extractKerbMetrics, parseCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
import type { CareerSaveData, MedalTier } from '#lib/games/kerb-racing/progression/types.js';
import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

const MAX_PLAUSIBLE_SPEED_MPS = 84;
const trackMinMsCache = new Map<string, number>();

function getMinLapMs(trackId: string): number {
	const cached = trackMinMsCache.get(trackId);
	if (cached !== undefined) return cached;
	const track = getTrackById(trackId);
	const minMs = Math.floor(
		(new TrackSpatialIndex(track, 256).totalLength / MAX_PLAUSIBLE_SPEED_MPS) * 1000
	);
	trackMinMsCache.set(trackId, minMs);
	return minMs;
}

export function summarizeKerbCareerState(save: CareerSaveData): string {
	return summarizeCareerProgress(save, TRACK_CATALOG);
}

export const kerbRacingServerPlugin: GameServerPlugin = {
	slug: 'kerb-racing',
	schemaVersion: 1,

	validateState(raw: unknown) {
		if (!isPlainRecord(raw)) return null;
		const parsed = parseCareerSave(JSON.stringify(raw), TRACK_CATALOG);
		return {
			state: parsed as unknown as Record<string, unknown>,
			resumeSummary: summarizeKerbCareerState(parsed)
		};
	},

	mergeStates(incomingRaw: Record<string, unknown>, existingRaw: Record<string, unknown>) {
		const incoming = parseCareerSave(JSON.stringify(incomingRaw), TRACK_CATALOG);
		const existing = parseCareerSave(JSON.stringify(existingRaw), TRACK_CATALOG);
		const merged = mergeCareerData(incoming, existing, TRACK_CATALOG);
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: summarizeKerbCareerState(merged)
		};
	},

	extractMetrics(state: Record<string, unknown>) {
		return extractKerbMetrics(parseCareerSave(JSON.stringify(state), TRACK_CATALOG), TRACK_CATALOG);
	},

	validateScore(raw: unknown): ValidatedScoreInput | null {
		if (!isPlainRecord(raw)) return null;
		if (typeof raw.boardKey !== 'string' || typeof raw.value !== 'number') return null;
		if (!Number.isFinite(raw.value) || raw.value <= 0) return null;

		const meta = isPlainRecord(raw.meta) ? raw.meta : {};
		const rawTrackId = typeof meta.trackId === 'string' ? meta.trackId : '';
		const track = getTrackById(rawTrackId);
		if (track.id !== rawTrackId) return null;

		const mode = meta.mode === 'time-trial' ? 'time-trial' : 'race';
		const expectedBoardKey = `${track.id}:${mode}`;
		if (raw.boardKey !== expectedBoardKey) return null;

		const lapTimeMs = Math.round(raw.value);
		if (lapTimeMs < getMinLapMs(track.id) || lapTimeMs > 600_000) {
			return null;
		}

		const car = getCarSpec(typeof meta.carId === 'string' ? meta.carId : 'gt3');
		const livery = getLivery(typeof meta.liveryId === 'string' ? meta.liveryId : 'crimson');
		const lapSeconds = lapTimeMs / 1000;
		const medal = evaluateMedal(lapSeconds, track.parTimes);
		const playerPos =
			mode === 'race' &&
			typeof meta.playerPosition === 'number' &&
			Number.isInteger(meta.playerPosition) &&
			meta.playerPosition >= 1 &&
			meta.playerPosition <= 8
				? meta.playerPosition
				: 0;

		const pointsEarned =
			(medal === 'gold' ? 100 : medal === 'silver' ? 55 : medal === 'bronze' ? 25 : 10) +
			(playerPos === 1 ? 40 : 0);

		return {
			boardKey: expectedBoardKey,
			direction: 'asc',
			value: lapTimeMs,
			formattedValue: formatLapTime(lapSeconds),
			pointsEarned,
			meta: {
				trackId: track.id,
				mode,
				carId: car.id,
				liveryId: livery.id,
				liveryHex: livery.hex,
				medal,
				playerPosition: playerPos
			}
		};
	},

	getMinRunDurationMs(validated: ValidatedScoreInput): number {
		const trackId = typeof validated.meta.trackId === 'string' ? validated.meta.trackId : '';
		return trackId ? getMinLapMs(trackId) : 5_000;
	},

	mergeScoreMeta(best, submitted, previous) {
		return {
			...best,
			hasRaceWin:
				submitted.playerPosition === 1 ||
				previous.playerPosition === 1 ||
				previous.hasRaceWin === true
		};
	},

	computeRankingContribution(scores: readonly GameScoreDoc[]) {
		const medals = new Map<string, MedalTier>();
		let raceWins = 0;
		for (const score of scores) {
			const { trackId, medal, mode, playerPosition, hasRaceWin } = score.meta;
			if (typeof trackId !== 'string') continue;
			const tier = medal === 'gold' || medal === 'silver' || medal === 'bronze' ? medal : 'none';
			medals.set(trackId, higherMedal(medals.get(trackId) ?? 'none', tier));
			if (mode === 'race' && (hasRaceWin === true || playerPosition === 1)) raceWins += 1;
		}

		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		for (const medal of medals.values()) {
			if (medal === 'gold') goldMedals += 1;
			if (medal === 'silver') silverMedals += 1;
			if (medal === 'bronze') bronzeMedals += 1;
		}
		const arcadePoints =
			goldMedals * 100 + silverMedals * 55 + bronzeMedals * 25 + medals.size * 10 + raceWins * 40;
		return { arcadePoints, goldMedals, silverMedals, bronzeMedals, raceWins };
	}
};
