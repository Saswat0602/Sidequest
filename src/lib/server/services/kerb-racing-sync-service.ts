import { getCarSpec, getLivery } from '#lib/games/kerb-racing/physics/catalog.js';
import {
	createDefaultCareerSave,
	evaluateMedal,
	higherMedal,
	recordLapCompletion,
	recordRaceFinishUnlock
} from '#lib/games/kerb-racing/progression/career.js';
import type {
	CareerSaveData,
	MedalTier,
	TrackRecord
} from '#lib/games/kerb-racing/progression/types.js';
import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
import type {
	GlobalRankingRow,
	KerbTrackLeaderboardRow,
	PublicUser,
	SubmitKerbRecordPayload
} from '#lib/platform/leaderboard/types.js';
import type {
	GlobalLeaderboardRepository,
	GlobalRankingDoc,
	KerbRacingRepository,
	KerbTrackRecordDoc
} from '#lib/server/repositories/types.js';

const MAX_PLAUSIBLE_SPEED_MPS = 84; // Upper physical ceiling above Formula V10 top speed

function computeMinPhysicalLapMs(track: TrackDefinition): number {
	const index = new TrackSpatialIndex(track, 256);
	return Math.floor((index.totalLength / MAX_PLAUSIBLE_SPEED_MPS) * 1000);
}

/**
 * Merges a local guest CareerSaveData with the persisted cloud CareerSaveData,
 * preserving highest medals, lowest valid lap times, and max completed laps.
 */
export function mergeCareerSaves(
	localSave: CareerSaveData,
	cloudSave: CareerSaveData | null,
	catalog: readonly TrackDefinition[] = TRACK_CATALOG
): CareerSaveData {
	if (!cloudSave) return localSave;

	const mergedRecords: Record<string, TrackRecord> = {};
	for (const track of catalog) {
		const a = localSave.records[track.id] ?? {
			bestLapSeconds: null,
			medal: 'none',
			completedLaps: 0
		};
		const b = cloudSave.records[track.id] ?? {
			bestLapSeconds: null,
			medal: 'none',
			completedLaps: 0
		};

		const bestLapSeconds: number | null =
			a.bestLapSeconds !== null && b.bestLapSeconds !== null
				? Math.min(a.bestLapSeconds, b.bestLapSeconds)
				: (a.bestLapSeconds ?? b.bestLapSeconds);

		mergedRecords[track.id] = {
			bestLapSeconds,
			medal: higherMedal(a.medal, b.medal),
			completedLaps: Math.max(a.completedLaps, b.completedLaps)
		};
	}

	return {
		...localSave,
		records: mergedRecords
	};
}

export function computeGlobalRankingFromCareer(
	user: PublicUser,
	save: CareerSaveData,
	raceWins: number,
	catalog: readonly TrackDefinition[] = TRACK_CATALOG
): GlobalRankingDoc {
	let goldMedals = 0;
	let silverMedals = 0;
	let bronzeMedals = 0;
	let arcadePoints = Math.max(0, raceWins) * 40;

	for (const track of catalog) {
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
		if (rec.completedLaps > 0) {
			arcadePoints += 10;
		}
	}

	return {
		userId: user.id,
		handle: user.handle,
		arcadePoints,
		goldMedals,
		silverMedals,
		bronzeMedals,
		raceWins,
		updatedAt: new Date()
	};
}

export async function syncUserCareer(
	kerbRepo: KerbRacingRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	incomingLocal: CareerSaveData | null
): Promise<CareerSaveData> {
	const existing = await kerbRepo.getCareer(user.id);
	const baseLocal = incomingLocal ?? createDefaultCareerSave(TRACK_CATALOG);
	const merged = mergeCareerSaves(baseLocal, existing?.save ?? null, TRACK_CATALOG);
	const raceWins = existing?.raceWins ?? 0;

	await kerbRepo.saveCareer({
		userId: user.id,
		save: merged,
		raceWins,
		updatedAt: new Date()
	});

	const ranking = computeGlobalRankingFromCareer(user, merged, raceWins, TRACK_CATALOG);
	await globalRepo.upsertRanking(ranking);
	return merged;
}

export type RecordSubmissionResult =
	| {
			readonly ok: true;
			readonly isNewTrackBest: boolean;
			readonly record: KerbTrackLeaderboardRow;
			readonly career: CareerSaveData;
			readonly globalRankings: readonly GlobalRankingRow[];
	  }
	| { readonly ok: false; readonly status: 400; readonly error: string };

export async function submitKerbRecord(
	kerbRepo: KerbRacingRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	payload: SubmitKerbRecordPayload
): Promise<RecordSubmissionResult> {
	const track = getTrackById(payload.trackId);
	if (track.id !== payload.trackId) {
		return { ok: false, status: 400, error: 'Unknown trackId.' };
	}
	if (!Number.isFinite(payload.lapTimeSeconds) || payload.lapTimeSeconds <= 0) {
		return { ok: false, status: 400, error: 'Invalid lapTimeSeconds.' };
	}

	const lapTimeMs = Math.round(payload.lapTimeSeconds * 1000);
	const minPhysicalMs = computeMinPhysicalLapMs(track);
	if (lapTimeMs < minPhysicalMs || lapTimeMs > 600_000) {
		return {
			ok: false,
			status: 400,
			error: 'Submitted lap time failed physical bounds validation.'
		};
	}

	const car = getCarSpec(payload.carId);
	const livery = getLivery(payload.liveryId);
	const medal: MedalTier = evaluateMedal(payload.lapTimeSeconds, track.parTimes);

	const prevCareerDoc = await kerbRepo.getCareer(user.id);
	let nextSave = prevCareerDoc?.save ?? createDefaultCareerSave(TRACK_CATALOG);
	nextSave = recordLapCompletion(nextSave, track, payload.lapTimeSeconds, TRACK_CATALOG).save;

	let raceWins = prevCareerDoc?.raceWins ?? 0;
	if (payload.mode === 'race' && typeof payload.playerPosition === 'number') {
		nextSave = recordRaceFinishUnlock(nextSave, track, payload.playerPosition, TRACK_CATALOG).save;
		if (payload.playerPosition === 1) {
			raceWins += 1;
		}
	}

	await kerbRepo.saveCareer({
		userId: user.id,
		save: nextSave,
		raceWins,
		updatedAt: new Date()
	});

	const prevBestDoc = await kerbRepo.getUserTrackRecord(user.id, track.id, payload.mode);
	const isNewTrackBest = !prevBestDoc || lapTimeMs < prevBestDoc.bestLapMs;
	const bestPos =
		payload.mode === 'race' && typeof payload.playerPosition === 'number'
			? prevBestDoc?.bestPosition !== null && prevBestDoc?.bestPosition !== undefined
				? Math.min(prevBestDoc.bestPosition, payload.playerPosition)
				: payload.playerPosition
			: (prevBestDoc?.bestPosition ?? null);

	const recordDoc: KerbTrackRecordDoc = isNewTrackBest
		? {
				userId: user.id,
				handle: user.handle,
				trackId: track.id,
				mode: payload.mode,
				carId: car.id,
				liveryId: livery.id,
				liveryHex: livery.hex,
				bestLapMs: lapTimeMs,
				medal: higherMedal(medal, prevBestDoc?.medal ?? 'none'),
				bestPosition: bestPos,
				updatedAt: new Date()
			}
		: {
				...prevBestDoc,
				medal: higherMedal(medal, prevBestDoc.medal),
				bestPosition: bestPos,
				updatedAt: new Date()
			};

	await kerbRepo.upsertTrackRecord(recordDoc);

	const ranking = computeGlobalRankingFromCareer(user, nextSave, raceWins, TRACK_CATALOG);
	await globalRepo.upsertRanking(ranking);
	const globalRankings = await globalRepo.getTopRankings(20);

	return {
		ok: true,
		isNewTrackBest,
		record: {
			rank: 0,
			userId: recordDoc.userId,
			handle: recordDoc.handle,
			trackId: recordDoc.trackId,
			mode: recordDoc.mode,
			carId: recordDoc.carId,
			liveryHex: recordDoc.liveryHex,
			bestLapMs: recordDoc.bestLapMs,
			medal: recordDoc.medal,
			bestPosition: recordDoc.bestPosition,
			updatedAt: recordDoc.updatedAt.toISOString()
		},
		career: nextSave,
		globalRankings
	};
}
