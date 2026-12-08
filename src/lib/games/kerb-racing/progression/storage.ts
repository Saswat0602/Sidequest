import {
	CAR_SPECS,
	HANDLING_PRESETS,
	LIVERIES,
	type CarId,
	type HandlingPresetId,
	type LiveryId
} from '#lib/games/kerb-racing/physics/catalog.js';
import {
	createDefaultCareerSave,
	mergeCareerData,
	summarizeCareerProgress
} from '#lib/games/kerb-racing/progression/career.js';
import type {
	CareerSaveData,
	MedalTier,
	SessionMode,
	TrackAtmosphereMode,
	TrackRecord
} from '#lib/games/kerb-racing/progression/types.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
import { createGameProgressClient } from '#lib/platform/progression/game-storage.js';
import type { GameSaveDescriptor } from '#lib/platform/progression/types.js';
import {
	getBrowserSessionStorage,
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

	if (!isPlainRecord(parsed) || parsed.version !== 1) {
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

	return {
		version: 1,
		selectedTrackId,
		selectedCarId: parseCarId(parsed.selectedCarId),
		selectedLiveryId: parseLiveryId(parsed.selectedLiveryId),
		selectedHandling: parseHandlingId(parsed.selectedHandling),
		atmosphere: parseAtmosphereMode(parsed.atmosphere),
		selectedMode: parseSessionMode(parsed.selectedMode),
		muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
		records
	};
}

export const kerbSaveDescriptor: GameSaveDescriptor<CareerSaveData> = {
	slug: 'kerb-racing',
	schemaVersion: 1,
	createDefault: () => createDefaultCareerSave(TRACK_CATALOG),
	parse: (raw: unknown) =>
		isPlainRecord(raw)
			? parseCareerSave(JSON.stringify(raw), TRACK_CATALOG)
			: createDefaultCareerSave(TRACK_CATALOG),
	merge: (local: CareerSaveData, cloud: CareerSaveData) =>
		mergeCareerData(local, cloud, TRACK_CATALOG),
	summarize: (save: CareerSaveData) => summarizeCareerProgress(save, TRACK_CATALOG)
};

export const kerbProgressClient = createGameProgressClient(kerbSaveDescriptor);

export function loadCareerSave(
	storage: StorageLike | null = getBrowserSessionStorage(),
	catalog: readonly TrackDefinition[] = TRACK_CATALOG
): CareerSaveData {
	return parseCareerSave(readRawStorage(CAREER_STORAGE_KEY, storage), catalog);
}

export function saveCareerSave(
	save: CareerSaveData,
	storage: StorageLike | null = getBrowserSessionStorage()
): void {
	writeRawStorage(CAREER_STORAGE_KEY, save, storage);
}
