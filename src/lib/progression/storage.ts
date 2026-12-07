import {
	CAR_SPECS,
	HANDLING_PRESETS,
	LIVERIES,
	type CarId,
	type HandlingPresetId,
	type LiveryId
} from '#lib/physics/catalog.js';
import { createDefaultCareerSave } from '#lib/progression/career.js';
import type { CareerSaveData, MedalTier, TrackRecord } from '#lib/progression/types.js';
import { TRACK_CATALOG } from '#lib/track/catalog.js';
import type { TrackDefinition } from '#lib/track/types.js';

export const CAREER_STORAGE_KEY = 'kerb_racing_career_v1';

export interface StorageLike {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

function parseTrackRecord(raw: unknown): TrackRecord {
	if (!isRecord(raw)) {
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

	if (!isRecord(parsed) || parsed.version !== 1) {
		return fallback;
	}

	const rawTrackId = parsed.selectedTrackId;
	const selectedTrackId =
		typeof rawTrackId === 'string' && catalog.some((t) => t.id === rawTrackId)
			? rawTrackId
			: fallback.selectedTrackId;

	const rawRecords = isRecord(parsed.records) ? parsed.records : {};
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
		muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
		records
	};
}

export function loadCareerSave(
	storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null,
	catalog: readonly TrackDefinition[] = TRACK_CATALOG
): CareerSaveData {
	if (!storage) return createDefaultCareerSave(catalog);
	try {
		return parseCareerSave(storage.getItem(CAREER_STORAGE_KEY), catalog);
	} catch {
		return createDefaultCareerSave(catalog);
	}
}

export function saveCareerSave(
	save: CareerSaveData,
	storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
	if (!storage) return;
	try {
		storage.setItem(CAREER_STORAGE_KEY, JSON.stringify(save));
	} catch {
		// Ignore quota or private-browsing storage errors gracefully
	}
}
