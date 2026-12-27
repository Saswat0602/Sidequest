import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { TORQUE_MAX_ENDLESS_METERS } from '#lib/games/torque-trials/game/constants.js';
import type { VehicleId } from '#lib/games/torque-trials/game/types.js';
import {
	isVehicleId,
	VEHICLE_ORDER,
	VEHICLE_PROFILES
} from '#lib/games/torque-trials/game/vehicles.js';

export const TORQUE_SAVE_SCHEMA_VERSION = 1;

export interface TorqueStageRecord {
	readonly bestTimeSec: number;
	readonly stars: number;
}

export interface TorqueSettings {
	readonly musicVol: number;
	readonly sfxVol: number;
	readonly screenShake: boolean;
}

export interface TorqueSaveV1 {
	readonly schemaVersion: number;
	readonly selectedVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly bestEndlessMeters: number;
	readonly totalRuns: number;
	readonly stageRecords: Readonly<Record<string, TorqueStageRecord>>;
	readonly settings: TorqueSettings;
}

export function createDefaultTorqueSave(): TorqueSaveV1 {
	return {
		schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
		selectedVehicleId: 'buggy_mk1',
		unlockedVehicles: ['buggy_mk1'],
		bestEndlessMeters: 0,
		totalRuns: 0,
		stageRecords: {},
		settings: { musicVol: 0.7, sfxVol: 0.8, screenShake: true }
	};
}

export function countTotalStars(save: TorqueSaveV1): number {
	let sum = 0;
	for (const rec of Object.values(save.stageRecords)) {
		sum += Math.max(0, Math.min(3, Math.floor(rec.stars)));
	}
	return sum;
}

function resolveUnlocked(stars: number, existing: readonly VehicleId[]): VehicleId[] {
	const set = new Set<VehicleId>(['buggy_mk1']);
	for (const id of existing) set.add(id);
	for (const id of VEHICLE_ORDER) {
		if (stars >= VEHICLE_PROFILES[id].unlockStars) set.add(id);
	}
	return VEHICLE_ORDER.filter((id) => set.has(id));
}

function boundedNum(raw: unknown, min: number, max: number, fallback: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
	return Math.max(min, Math.min(max, raw));
}

export function parseTorqueSave(raw: unknown): TorqueSaveV1 {
	if (!isPlainRecord(raw)) return createDefaultTorqueSave();
	const records: Record<string, TorqueStageRecord> = {};
	if (isPlainRecord(raw.stageRecords)) {
		for (const [k, v] of Object.entries(raw.stageRecords)) {
			if (!/^[a-z0-9_-]{2,40}$/i.test(k) || !isPlainRecord(v)) continue;
			const stars = Math.floor(boundedNum(v.stars, 0, 3, 0));
			const bestTimeSec = Math.round(boundedNum(v.bestTimeSec, 1, 3600, 999) * 100) / 100;
			records[k] = { bestTimeSec, stars };
		}
	}
	let starsTotal = 0;
	for (const r of Object.values(records)) starsTotal += r.stars;
	const existingUnlocked: VehicleId[] = [];
	if (Array.isArray(raw.unlockedVehicles)) {
		for (const item of raw.unlockedVehicles) {
			if (isVehicleId(item)) existingUnlocked.push(item);
		}
	}
	const unlocked = resolveUnlocked(starsTotal, existingUnlocked);
	const selected: VehicleId =
		isVehicleId(raw.selectedVehicleId) && unlocked.includes(raw.selectedVehicleId)
			? raw.selectedVehicleId
			: 'buggy_mk1';
	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	return {
		schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
		selectedVehicleId: selected,
		unlockedVehicles: unlocked,
		bestEndlessMeters: Math.floor(
			boundedNum(raw.bestEndlessMeters, 0, TORQUE_MAX_ENDLESS_METERS, 0)
		),
		totalRuns: Math.floor(boundedNum(raw.totalRuns, 0, 50_000, 0)),
		stageRecords: records,
		settings: {
			musicVol: boundedNum(settingsRaw.musicVol, 0, 1, 0.7),
			sfxVol: boundedNum(settingsRaw.sfxVol, 0, 1, 0.8),
			screenShake: settingsRaw.screenShake !== false
		}
	};
}

export function mergeTorqueSaves(local: TorqueSaveV1, cloud: TorqueSaveV1): TorqueSaveV1 {
	const mergedRecs: Record<string, TorqueStageRecord> = { ...cloud.stageRecords };
	for (const [k, lr] of Object.entries(local.stageRecords)) {
		const cr = mergedRecs[k];
		if (!cr) mergedRecs[k] = lr;
		else {
			mergedRecs[k] = {
				bestTimeSec: Math.min(lr.bestTimeSec, cr.bestTimeSec),
				stars: Math.max(lr.stars, cr.stars)
			};
		}
	}
	let totalStars = 0;
	for (const r of Object.values(mergedRecs)) totalStars += r.stars;
	const unlocked = resolveUnlocked(totalStars, [
		...local.unlockedVehicles,
		...cloud.unlockedVehicles
	]);
	return {
		schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
		selectedVehicleId: unlocked.includes(local.selectedVehicleId)
			? local.selectedVehicleId
			: 'buggy_mk1',
		unlockedVehicles: unlocked,
		bestEndlessMeters: Math.max(local.bestEndlessMeters, cloud.bestEndlessMeters),
		totalRuns: Math.max(local.totalRuns, cloud.totalRuns),
		stageRecords: mergedRecs,
		settings: local.settings
	};
}

export function extractTorqueMetrics(save: TorqueSaveV1): UnifiedGameMetrics {
	const stars = countTotalStars(save);
	const starTier = stars >= 24 ? 3 : stars >= 10 ? 2 : stars >= 3 ? 1 : 0;
	return {
		bestScore:
			save.bestEndlessMeters > 0 ? `${save.bestEndlessMeters}m` : stars > 0 ? `${stars}★` : null,
		stars: starTier,
		unlockedLevel: Math.min(12, Math.max(1, Object.keys(save.stageRecords).length + 1)),
		plays: save.totalRuns,
		lastPlayed: null
	};
}

export function summarizeTorqueSave(save: TorqueSaveV1): string {
	const stars = countTotalStars(save);
	return stars > 0 || save.bestEndlessMeters > 0
		? `${stars} / 36★ · Best ${save.bestEndlessMeters}m`
		: 'Ready to drive';
}

export const torqueTrialsSaveDescriptor: GameSaveDescriptor<TorqueSaveV1> = {
	slug: 'torque-trials',
	schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultTorqueSave,
	parse: parseTorqueSave,
	merge: mergeTorqueSaves,
	summarize: summarizeTorqueSave,
	extractMetrics: extractTorqueMetrics
};
