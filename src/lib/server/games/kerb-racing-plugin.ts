import { formatLapTime } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
import { getCarSpec, getLivery } from '#lib/games/kerb-racing/physics/catalog.js';
import {
	createDefaultCareerSave,
	evaluateMedal,
	summarizeCareerProgress
} from '#lib/games/kerb-racing/progression/career.js';
import { parseCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
import type { CareerSaveData } from '#lib/games/kerb-racing/progression/types.js';
import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';
import { mergeCareerSaves } from '#lib/server/services/kerb-racing-sync-service.js';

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
		const merged = mergeCareerSaves(incoming, existing, TRACK_CATALOG);
		return {
			state: merged as unknown as Record<string, unknown>,
			resumeSummary: summarizeKerbCareerState(merged)
		};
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

	computeRankingContribution(
		stateRaw: Record<string, unknown> | null,
		scores: readonly GameScoreDoc[]
	) {
		const save = stateRaw
			? parseCareerSave(JSON.stringify(stateRaw), TRACK_CATALOG)
			: createDefaultCareerSave(TRACK_CATALOG);

		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		let raceWins = 0;
		let arcadePoints = 0;

		for (const track of TRACK_CATALOG) {
			const rec = save.records[track.id];
			if (!rec) continue;
			if (rec.medal === 'gold') {
				goldMedals += 1;
				arcadePoints += 100;
			} else if (rec.medal === 'silver') {
				silverMedals += 1;
				arcadePoints += 55;
			} else if (rec.medal === 'bronze') {
				bronzeMedals += 1;
				arcadePoints += 25;
			}
			if (rec.completedLaps > 0) arcadePoints += 10;
		}

		for (const sc of scores) {
			if (sc.meta.playerPosition === 1) {
				raceWins += 1;
			}
		}
		arcadePoints += raceWins * 40;

		return { arcadePoints, goldMedals, silverMedals, bronzeMedals, raceWins };
	}
};
