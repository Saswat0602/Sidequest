import { formatLapTime } from '#lib/games/kerb-racing/game/timing.js';
import { getCarSpec, getLivery, type CarId } from '#lib/games/kerb-racing/physics/catalog.js';
import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import {
	higherMedal,
	isTrackUnlocked,
	mergeCareerData,
	evaluateMedal,
	summarizeCareerProgress
} from '#lib/games/kerb-racing/progression/career.js';
import {
	createDefaultGarageUpgrades,
	createDefaultKerbWallet,
	MAX_GARAGE_UPGRADE_RANK,
	STARTER_CARS,
	STARTER_LIVERIES
} from '#lib/games/kerb-racing/progression/economy.js';
import {
	applyKerbPurchase,
	applyKerbReward,
	grandfatherLegacyKerbSave
} from '#lib/games/kerb-racing/progression/economy-ops.js';
import { extractKerbMetrics, parseCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
import {
	MAX_GRID_RIVALS,
	type AiDifficultyId,
	type CareerSaveData,
	type MedalTier,
	type SpecClass,
	type TrackRecord
} from '#lib/games/kerb-racing/progression/types.js';
import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import type { GameServerPlugin, ValidatedScoreInput } from '#lib/server/games/types.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

const AVERAGE_SPEED_FACTOR = 0.92;
const trackLengthCache = new Map<string, number>();

function getTrackLengthMeters(trackId: string): number {
	const cached = trackLengthCache.get(trackId);
	if (cached !== undefined) return cached;
	const length = new TrackSpatialIndex(getTrackById(trackId), 256).totalLength;
	trackLengthCache.set(trackId, length);
	return length;
}

function getMinLapMs(trackId: string, carId: CarId = 'v10', engineRank = 0): number {
	const car = getCarSpec(carId);
	const clampedRank = Math.max(0, Math.min(MAX_GARAGE_UPGRADE_RANK, Math.floor(engineRank)));
	const engineMult = 1 + clampedRank * 0.03;
	const gearSpeeds = car.gearTopSpeeds;
	const topGearSpeed = gearSpeeds[gearSpeeds.length - 1] ?? VEHICLE_CONSTANTS.gearTopSpeeds[5];
	const maxPlausibleAvgSpeed =
		Math.max(topGearSpeed, 66 * car.topSpeedScale) * engineMult * AVERAGE_SPEED_FACTOR;
	return Math.floor((getTrackLengthMeters(trackId) / maxPlausibleAvgSpeed) * 1000);
}

function parseDifficulty(raw: unknown): AiDifficultyId {
	return raw === 'rookie' || raw === 'pro' || raw === 'ace' ? raw : 'club';
}

function parseClampedInt(raw: unknown, fallback: number, max: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
	const n = Math.floor(raw);
	return n < 0 ? 0 : n > max ? max : n;
}

const MAX_TRACK_LAPS = 100_000;

function deriveVerifiedRecords(
	existing: CareerSaveData | null,
	incoming: CareerSaveData,
	scores: readonly GameScoreDoc[]
): Record<string, TrackRecord> {
	const records: Record<string, TrackRecord> = {};
	for (const track of TRACK_CATALOG) {
		const prev = existing?.records[track.id] ?? {
			bestLapSeconds: null,
			medal: 'none',
			completedLaps: 0
		};
		let bestLapSeconds = prev.bestLapSeconds;
		let medal: MedalTier = prev.medal;

		for (const score of scores) {
			if (score.meta.trackId !== track.id) continue;
			const scoreCar = typeof score.meta.carId === 'string' ? (score.meta.carId as CarId) : 'v10';
			const scoreEngine =
				score.meta.specClass === 'tuned'
					? parseClampedInt(score.meta.engineRank, 0, MAX_GARAGE_UPGRADE_RANK)
					: 0;
			if (score.value < getMinLapMs(track.id, scoreCar, scoreEngine)) continue;
			const sec = score.value / 1000;
			bestLapSeconds = bestLapSeconds === null ? sec : Math.min(bestLapSeconds, sec);
			medal = higherMedal(medal, evaluateMedal(sec, track.parTimes));
			const pos = score.meta.playerPosition;
			if (
				score.meta.mode === 'race' &&
				(score.meta.hasRaceWin === true || (typeof pos === 'number' && pos >= 1 && pos <= 3))
			) {
				medal = higherMedal(medal, 'bronze');
			}
		}

		records[track.id] = {
			bestLapSeconds,
			medal,
			completedLaps: prev.completedLaps
		};
	}

	for (const track of TRACK_CATALOG) {
		if (!isTrackUnlocked(track, TRACK_CATALOG, records)) continue;
		const safeIncomingLaps = Math.min(
			MAX_TRACK_LAPS,
			Math.max(0, Math.floor(incoming.records[track.id]?.completedLaps ?? 0))
		);
		records[track.id] = {
			...records[track.id],
			completedLaps: Math.max(records[track.id].completedLaps, safeIncomingLaps)
		};
	}

	return records;
}

function reconcileKerbState(
	incomingRaw: Record<string, unknown>,
	existingRaw: Record<string, unknown> | null,
	scores: readonly GameScoreDoc[]
): CareerSaveData {
	const incoming = parseCareerSave(JSON.stringify(incomingRaw), TRACK_CATALOG);
	const isLegacyExisting = existingRaw !== null && existingRaw.version === 1;
	const parsedExisting = existingRaw
		? parseCareerSave(JSON.stringify(existingRaw), TRACK_CATALOG)
		: null;
	const existing =
		parsedExisting && isLegacyExisting ? grandfatherLegacyKerbSave(parsedExisting) : parsedExisting;
	const records = deriveVerifiedRecords(existing, incoming, scores);
	const targetTrack = getTrackById(incoming.selectedTrackId);
	const selectedTrackId = isTrackUnlocked(targetTrack, TRACK_CATALOG, records)
		? targetTrack.id
		: TRACK_CATALOG[0].id;

	// Economy fields strictly come from existing authoritative state (never incoming client PUT).
	const wallet = existing?.wallet ?? createDefaultKerbWallet();
	const unlockedCars = existing?.unlockedCars ?? [...STARTER_CARS];
	const unlockedLiveries = existing?.unlockedLiveries ?? [...STARTER_LIVERIES];
	const carUpgrades = existing?.carUpgrades ?? createDefaultGarageUpgrades();
	const lastDailyWinDay = existing?.lastDailyWinDay ?? null;
	const recentPurchaseIds = existing?.recentPurchaseIds ?? [];
	const selectedCarId = unlockedCars.includes(incoming.selectedCarId)
		? incoming.selectedCarId
		: 'gt3';
	const selectedLiveryId = unlockedLiveries.includes(incoming.selectedLiveryId)
		? incoming.selectedLiveryId
		: 'crimson';

	return {
		version: 2,
		selectedTrackId,
		selectedCarId,
		selectedLiveryId,
		selectedHandling: incoming.selectedHandling,
		atmosphere: incoming.atmosphere,
		selectedMode: incoming.selectedMode,
		raceLaps: incoming.raceLaps,
		aiDifficulty: incoming.aiDifficulty,
		gridRivals: incoming.gridRivals,
		trackDirection: incoming.trackDirection,
		racingLineEnabled: incoming.racingLineEnabled,
		transmission: incoming.transmission,
		muted: incoming.muted,
		wallet,
		unlockedCars,
		unlockedLiveries,
		carUpgrades,
		lastDailyWinDay,
		recentPurchaseIds,
		...(existing?.grandfatheredLegacy ? { grandfatheredLegacy: true } : {}),
		records
	};
}

export function summarizeKerbCareerState(save: CareerSaveData): string {
	return summarizeCareerProgress(save, TRACK_CATALOG);
}

export const kerbRacingServerPlugin: GameServerPlugin = {
	slug: 'kerb-racing',
	schemaVersion: 2,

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

	reconcileState(incomingRaw, existingRaw, scores) {
		const reconciled = reconcileKerbState(incomingRaw, existingRaw, scores);
		return {
			state: reconciled as unknown as Record<string, unknown>,
			resumeSummary: summarizeKerbCareerState(reconciled)
		};
	},

	extractMetrics(state: Record<string, unknown>) {
		return extractKerbMetrics(parseCareerSave(JSON.stringify(state), TRACK_CATALOG), TRACK_CATALOG);
	},
	progressRecordLimits(state) {
		const { records } = parseCareerSave(JSON.stringify(state), TRACK_CATALOG);
		return Object.fromEntries(
			TRACK_CATALOG.map((track) => [
				track.id,
				isTrackUnlocked(track, TRACK_CATALOG, records) ? MAX_TRACK_LAPS : 0
			])
		);
	},

	validateScore(raw: unknown): ValidatedScoreInput | null {
		if (!isPlainRecord(raw)) return null;
		if (typeof raw.boardKey !== 'string' || typeof raw.value !== 'number') return null;
		if (!Number.isFinite(raw.value) || raw.value <= 0) return null;

		const meta = isPlainRecord(raw.meta) ? raw.meta : {};
		const rawTrackId = typeof meta.trackId === 'string' ? meta.trackId : '';
		const track = getTrackById(rawTrackId);
		if (track.id !== rawTrackId) return null;

		if (meta.mode !== 'race' && meta.mode !== 'time-trial') return null;
		const mode = meta.mode;
		const expectedBoardKey = `${track.id}:${mode}`;
		if (raw.boardKey !== expectedBoardKey) return null;

		const car = getCarSpec(typeof meta.carId === 'string' ? meta.carId : 'gt3');
		const livery = getLivery(typeof meta.liveryId === 'string' ? meta.liveryId : 'crimson');
		const specClass: SpecClass =
			mode === 'time-trial' ? 'stock' : meta.specClass === 'tuned' ? 'tuned' : 'stock';
		const engineRank =
			specClass === 'tuned' ? parseClampedInt(meta.engineRank, 0, MAX_GARAGE_UPGRADE_RANK) : 0;
		const lapTimeMs = Math.round(raw.value);
		if (lapTimeMs < getMinLapMs(track.id, car.id, engineRank) || lapTimeMs > 600_000) {
			return null;
		}

		const lapSeconds = lapTimeMs / 1000;
		const medal = evaluateMedal(lapSeconds, track.parTimes);
		const playerPos =
			mode === 'race' &&
			typeof meta.playerPosition === 'number' &&
			Number.isInteger(meta.playerPosition) &&
			meta.playerPosition >= 1 &&
			meta.playerPosition <= MAX_GRID_RIVALS + 1
				? meta.playerPosition
				: 0;
		const direction = meta.direction === 'reverse' ? 'reverse' : 'forward';
		const aiDifficulty = parseDifficulty(meta.aiDifficulty);
		const wallHits = parseClampedInt(meta.wallHits, 0, 500);
		const rewardKind = mode === 'race' && meta.rewardKind === 'race-finish' ? 'race-finish' : 'lap';
		const targetLaps = Math.max(1, parseClampedInt(meta.targetLaps, track.targetLaps, 10));
		const completedLaps = parseClampedInt(meta.completedLaps, rewardKind === 'lap' ? 1 : 0, 10);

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
				direction,
				carId: car.id,
				liveryId: livery.id,
				liveryHex: livery.hex,
				medal,
				playerPosition: playerPos,
				specClass,
				engineRank,
				aiDifficulty,
				wallHits,
				rewardKind,
				targetLaps,
				completedLaps
			}
		};
	},

	computeAndApplyRunReward(validated, stateRaw, now) {
		const current = parseCareerSave(JSON.stringify(stateRaw), TRACK_CATALOG);
		const medalRaw = validated.meta.medal;
		const medal: MedalTier =
			medalRaw === 'gold' || medalRaw === 'silver' || medalRaw === 'bronze' ? medalRaw : 'none';
		const kind = validated.meta.rewardKind === 'race-finish' ? 'race-finish' : 'lap';
		const playerPosition =
			typeof validated.meta.playerPosition === 'number' ? validated.meta.playerPosition : 0;
		const aiDifficulty = parseDifficulty(validated.meta.aiDifficulty);
		const wallHits = parseClampedInt(validated.meta.wallHits, 0, 500);
		const completedLaps = parseClampedInt(validated.meta.completedLaps, 1, 10);
		const targetLaps = Math.max(1, parseClampedInt(validated.meta.targetLaps, 1, 10));
		const out = applyKerbReward(
			current,
			{ kind, medal, aiDifficulty, playerPosition, wallHits, completedLaps, targetLaps },
			now.getTime()
		);
		return {
			state: out.save as unknown as Record<string, unknown>,
			resumeSummary: summarizeKerbCareerState(out.save),
			summary: out.summary
		};
	},

	validatePurchase(stateRaw, request) {
		const current = parseCareerSave(JSON.stringify(stateRaw), TRACK_CATALOG);
		const res = applyKerbPurchase(current, request);
		if (!res.ok) return res;
		return {
			ok: true,
			duplicate: res.duplicate,
			coinsSpent: res.coinsSpent,
			wallet: res.wallet,
			state: res.save as unknown as Record<string, unknown>,
			resumeSummary: summarizeKerbCareerState(res.save)
		};
	},

	getMinRunDurationMs(validated: ValidatedScoreInput): number {
		const trackId = typeof validated.meta.trackId === 'string' ? validated.meta.trackId : '';
		const carId =
			typeof validated.meta.carId === 'string' ? (validated.meta.carId as CarId) : 'v10';
		const engineRank =
			validated.meta.specClass === 'tuned'
				? parseClampedInt(validated.meta.engineRank, 0, MAX_GARAGE_UPGRADE_RANK)
				: 0;
		return trackId ? getMinLapMs(trackId, carId, engineRank) : 5_000;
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
