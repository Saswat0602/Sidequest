import {
	CAR_SPECS,
	HANDLING_PRESETS,
	LIVERIES,
	type CarId,
	type HandlingPresetId,
	type LiveryId
} from '#lib/games/kerb-racing/physics/catalog.js';
import { formatLapTime } from '#lib/games/kerb-racing/game/timing.js';
import {
	createDefaultCareerSave,
	isTrackUnlocked,
	mergeCareerData,
	summarizeCareerProgress
} from '#lib/games/kerb-racing/progression/career.js';
import {
	KERB_MAX_DRIVER_LEVEL,
	sanitizeGarageUpgrades,
	sanitizeUnlockedCars,
	sanitizeUnlockedLiveries
} from '#lib/games/kerb-racing/progression/economy.js';
import {
	MAX_GRID_RIVALS,
	RACE_LAP_OPTIONS,
	type AiDifficultyId,
	type CareerSaveData,
	type MedalTier,
	type RaceConfig,
	type RaceLapOption,
	type SessionMode,
	type SpecClass,
	type TrackAtmosphereMode,
	type TrackRecord,
	type TransmissionMode
} from '#lib/games/kerb-racing/progression/types.js';
import { normalizeWallet, sanitizePurchaseIdList } from '#lib/platform/progression/economy.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type { TrackDefinition, TrackDirection } from '#lib/games/kerb-racing/track/types.js';
import { createGameProgressClient } from '#lib/platform/progression/game-storage.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import {
	getResilientSessionStorage,
	isPlainRecord,
	readRawStorage,
	type StorageLike,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

export const CAREER_STORAGE_KEY = 'sq_game_v1_kerb-racing';
export type { StorageLike };

function isValidMedal(value: unknown): value is MedalTier {
	return value === 'none' || value === 'bronze' || value === 'silver' || value === 'gold';
}

function parseCarId(value: unknown): CarId {
	return CAR_SPECS.some((c) => c.id === value) ? (value as CarId) : 'gt3';
}

function parseLiveryId(value: unknown): LiveryId {
	return LIVERIES.some((l) => l.id === value) ? (value as LiveryId) : 'crimson';
}

function parseHandlingId(value: unknown): HandlingPresetId {
	return HANDLING_PRESETS.some((h) => h.id === value) ? (value as HandlingPresetId) : 'sport';
}

function parseAtmosphereMode(value: unknown): TrackAtmosphereMode {
	return value === 'day' || value === 'night' ? value : 'auto';
}

function parseSessionMode(value: unknown): SessionMode {
	return value === 'time-trial' ? 'time-trial' : 'race';
}

function parseRaceLaps(value: unknown): RaceLapOption {
	if (typeof value === 'number' && RACE_LAP_OPTIONS.includes(value as RaceLapOption)) {
		return value as RaceLapOption;
	}
	return 3;
}

function parseAiDifficulty(value: unknown): AiDifficultyId {
	return value === 'rookie' || value === 'pro' || value === 'ace' ? value : 'club';
}

function parseGridRivals(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return 5;
	const n = Math.floor(value);
	return n < 0 ? 0 : n > MAX_GRID_RIVALS ? MAX_GRID_RIVALS : n;
}

function parseTrackDirection(value: unknown): TrackDirection {
	return value === 'reverse' ? 'reverse' : 'forward';
}

function parseTransmission(value: unknown): TransmissionMode {
	return value === 'manual' ? 'manual' : 'auto';
}

export function extractRaceConfig(save: CareerSaveData): RaceConfig {
	return {
		laps: save.raceLaps,
		aiDifficulty: save.aiDifficulty,
		gridRivals: save.gridRivals,
		direction: save.trackDirection,
		racingLineEnabled: save.racingLineEnabled,
		transmission: save.transmission
	};
}

function parseTrackRecord(raw: unknown): TrackRecord {
	if (!isPlainRecord(raw)) {
		return { bestLapSeconds: null, medal: 'none', completedLaps: 0 };
	}
	const best =
		typeof raw.bestLapSeconds === 'number' &&
		Number.isFinite(raw.bestLapSeconds) &&
		raw.bestLapSeconds > 0
			? raw.bestLapSeconds
			: null;
	const medal = isValidMedal(raw.medal) ? raw.medal : 'none';
	const completedLaps =
		typeof raw.completedLaps === 'number' &&
		Number.isInteger(raw.completedLaps) &&
		raw.completedLaps >= 0
			? raw.completedLaps
			: 0;
	return { bestLapSeconds: best, medal, completedLaps };
}

/** Validates untrusted JSON data against CareerSaveData schema, falling back safely. */
export function parseCareerSave(
	rawJson: string | null,
	catalog: readonly TrackDefinition[] = TRACK_CATALOG
): CareerSaveData {
	const fallback = createDefaultCareerSave(catalog);
	if (!rawJson) return fallback;

	let parsed: unknown;
	try {
		parsed = JSON.parse(rawJson);
	} catch {
		return fallback;
	}

	if (!isPlainRecord(parsed) || (parsed.version !== 1 && parsed.version !== 2)) {
		return fallback;
	}

	const rawTrackId = parsed.selectedTrackId;
	const selectedTrackId =
		typeof rawTrackId === 'string' && catalog.some((t) => t.id === rawTrackId)
			? rawTrackId
			: fallback.selectedTrackId;

	const rawRecords = isPlainRecord(parsed.records) ? parsed.records : {};
	const records: Record<string, TrackRecord> = {};
	for (const track of catalog) {
		records[track.id] = parseTrackRecord(rawRecords[track.id]);
	}

	const isLegacyV1 = parsed.version === 1;
	const unlockedCars = sanitizeUnlockedCars(parsed.unlockedCars);
	const unlockedLiveries = sanitizeUnlockedLiveries(parsed.unlockedLiveries);
	const requestedCar = parseCarId(parsed.selectedCarId);
	const requestedLivery = parseLiveryId(parsed.selectedLiveryId);
	const lastDailyWinDay =
		typeof parsed.lastDailyWinDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastDailyWinDay)
			? parsed.lastDailyWinDay
			: null;

	return {
		version: 2,
		selectedTrackId,
		selectedCarId: isLegacyV1 || unlockedCars.includes(requestedCar) ? requestedCar : 'gt3',
		selectedLiveryId:
			isLegacyV1 || unlockedLiveries.includes(requestedLivery) ? requestedLivery : 'crimson',
		selectedHandling: parseHandlingId(parsed.selectedHandling),
		atmosphere: parseAtmosphereMode(parsed.atmosphere),
		selectedMode: parseSessionMode(parsed.selectedMode),
		raceLaps: parseRaceLaps(parsed.raceLaps),
		aiDifficulty: parseAiDifficulty(parsed.aiDifficulty),
		gridRivals: parseGridRivals(parsed.gridRivals),
		trackDirection: parseTrackDirection(parsed.trackDirection),
		racingLineEnabled:
			typeof parsed.racingLineEnabled === 'boolean' ? parsed.racingLineEnabled : true,
		transmission: parseTransmission(parsed.transmission),
		muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
		wallet: normalizeWallet(parsed.wallet, KERB_MAX_DRIVER_LEVEL),
		unlockedCars,
		unlockedLiveries,
		carUpgrades: sanitizeGarageUpgrades(parsed.carUpgrades),
		lastDailyWinDay,
		recentPurchaseIds: sanitizePurchaseIdList(parsed.recentPurchaseIds),
		...(parsed.grandfatheredLegacy === true ? { grandfatheredLegacy: true } : {}),
		records
	};
}

export function extractKerbMetrics(
	save: CareerSaveData,
	catalog: readonly TrackDefinition[] = TRACK_CATALOG,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	let stars = 0;
	let plays = 0;
	let unlockedLevel = 1;
	let bestLapSeconds: number | null = null;

	for (const track of catalog) {
		if (isTrackUnlocked(track, catalog, save.records)) {
			unlockedLevel = Math.max(unlockedLevel, track.levelNumber);
		}
		const rec = save.records[track.id];
		if (!rec) continue;
		plays += rec.completedLaps;
		if (rec.medal === 'gold') stars += 3;
		else if (rec.medal === 'silver') stars += 2;
		else if (rec.medal === 'bronze') stars += 1;
		if (rec.bestLapSeconds !== null) {
			bestLapSeconds =
				bestLapSeconds === null ? rec.bestLapSeconds : Math.min(bestLapSeconds, rec.bestLapSeconds);
		}
	}

	return {
		bestScore: bestLapSeconds !== null ? formatLapTime(bestLapSeconds) : null,
		stars,
		unlockedLevel,
		plays,
		lastPlayed
	};
}

export const kerbSaveDescriptor: GameSaveDescriptor<CareerSaveData> = {
	slug: 'kerb-racing',
	schemaVersion: 2,
	createDefault: () => createDefaultCareerSave(TRACK_CATALOG),
	parse: (raw: unknown) =>
		isPlainRecord(raw)
			? parseCareerSave(JSON.stringify(raw), TRACK_CATALOG)
			: createDefaultCareerSave(TRACK_CATALOG),
	merge: (local: CareerSaveData, cloud: CareerSaveData) =>
		mergeCareerData(local, cloud, TRACK_CATALOG),
	summarize: (save: CareerSaveData) => summarizeCareerProgress(save, TRACK_CATALOG),
	extractMetrics: (save: CareerSaveData) => extractKerbMetrics(save, TRACK_CATALOG)
};

export interface KerbScoreSubmissionInput {
	readonly trackId: string;
	readonly mode: SessionMode;
	readonly trackDirection?: TrackDirection;
	readonly carId: CarId;
	readonly liveryId: LiveryId;
	readonly handling: HandlingPresetId;
	readonly lapTimeSeconds: number;
	readonly playerPosition?: number;
	readonly aiDifficulty?: AiDifficultyId;
	readonly wallHits?: number;
	readonly rewardKind?: 'lap' | 'race-finish';
	readonly completedLaps?: number;
	readonly targetLaps?: number;
	readonly specClass?: SpecClass;
	readonly engineRank?: number;
	readonly runToken?: string;
}

export function createKerbScoreSubmission(payload: KerbScoreSubmissionInput): GameScoreSubmission {
	return {
		boardKey: `${payload.trackId}:${payload.mode}`,
		direction: 'asc',
		value: Math.round(payload.lapTimeSeconds * 1000),
		formattedValue: `${payload.lapTimeSeconds.toFixed(3)}s`,
		...(payload.runToken ? { runToken: payload.runToken } : {}),
		meta: {
			trackId: payload.trackId,
			mode: payload.mode,
			direction: payload.trackDirection === 'reverse' ? 'reverse' : 'forward',
			carId: payload.carId,
			liveryId: payload.liveryId,
			handling: payload.handling,
			playerPosition: payload.playerPosition ?? 0,
			...(payload.aiDifficulty ? { aiDifficulty: payload.aiDifficulty } : {}),
			...(payload.wallHits !== undefined ? { wallHits: payload.wallHits } : {}),
			...(payload.rewardKind ? { rewardKind: payload.rewardKind } : {}),
			...(payload.completedLaps !== undefined ? { completedLaps: payload.completedLaps } : {}),
			...(payload.targetLaps !== undefined ? { targetLaps: payload.targetLaps } : {}),
			...(payload.specClass ? { specClass: payload.specClass } : {}),
			...(payload.engineRank !== undefined ? { engineRank: payload.engineRank } : {})
		}
	};
}

export const kerbProgressClient = createGameProgressClient(kerbSaveDescriptor);

export function loadCareerSave(
	storage: StorageLike | null = getResilientSessionStorage(),
	catalog: readonly TrackDefinition[] = TRACK_CATALOG
): CareerSaveData {
	return parseCareerSave(readRawStorage(CAREER_STORAGE_KEY, storage), catalog);
}

export function saveCareerSave(
	save: CareerSaveData,
	storage: StorageLike | null = getResilientSessionStorage()
): void {
	writeRawStorage(CAREER_STORAGE_KEY, save, storage);
}
