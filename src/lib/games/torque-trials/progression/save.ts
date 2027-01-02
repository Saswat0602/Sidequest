import {
	appendPurchaseId,
	createDefaultWallet,
	normalizeWallet,
	sanitizePurchaseIdList,
	type WalletState
} from '#lib/platform/progression/economy.js';
import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import { TORQUE_MAX_ENDLESS_METERS } from '#lib/games/torque-trials/game/constants.js';
import {
	sanitizeEquippedParts,
	sanitizeOwnedParts,
	type TuningPartId
} from '#lib/games/torque-trials/game/tuning-parts.js';
import type {
	TorqueTouchMode,
	TorqueVehicleUpgrades,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import {
	createDefaultAllUpgrades,
	sanitizeAllUpgrades
} from '#lib/games/torque-trials/game/upgrades.js';
import {
	isVehicleId,
	VEHICLE_ORDER,
	VEHICLE_PROFILES
} from '#lib/games/torque-trials/game/vehicles.js';

export const TORQUE_SAVE_SCHEMA_VERSION = 3;

export const TORQUE_PAINT_SWATCHES = {
	stock: { label: 'Stock', hex: '', costCoins: 0 },
	crimson: { label: 'Crimson', hex: '#b92b27', costCoins: 450 },
	ochre: { label: 'Ochre', hex: '#b56e28', costCoins: 450 },
	forest: { label: 'Forest', hex: '#2f6b47', costCoins: 500 },
	cobalt: { label: 'Cobalt', hex: '#2f5885', costCoins: 550 },
	slate: { label: 'Carbon', hex: '#383836', costCoins: 650 }
} as const;

export type TorquePaintId = keyof typeof TORQUE_PAINT_SWATCHES;
export const TORQUE_PAINT_ORDER: readonly TorquePaintId[] = Object.keys(
	TORQUE_PAINT_SWATCHES
) as TorquePaintId[];

export function isTorquePaintId(value: unknown): value is TorquePaintId {
	return typeof value === 'string' && value in TORQUE_PAINT_SWATCHES;
}

export interface TorqueStageRecord {
	readonly bestTimeSec: number;
	readonly stars: number;
}

export interface TorqueSettings {
	readonly musicVol: number;
	readonly sfxVol: number;
	readonly screenShake: boolean;
	readonly touchMode: TorqueTouchMode;
	readonly haptics: boolean;
	readonly showGhost: boolean;
}

export interface TorqueSaveData {
	readonly schemaVersion: number;
	readonly selectedVehicleId: VehicleId;
	readonly unlockedVehicles: readonly VehicleId[];
	readonly bestEndlessMeters: number;
	readonly totalRuns: number;
	readonly stageRecords: Readonly<Record<string, TorqueStageRecord>>;
	readonly wallet: WalletState;
	readonly gems: number;
	readonly upgrades: Readonly<Record<VehicleId, TorqueVehicleUpgrades>>;
	readonly ownedParts: readonly TuningPartId[];
	readonly equippedParts: readonly TuningPartId[];
	readonly ownedPaints: readonly TorquePaintId[];
	readonly selectedPaints: Readonly<Partial<Record<VehicleId, TorquePaintId>>>;
	readonly recentPurchaseIds: readonly string[];
	readonly settings: TorqueSettings;
}

export type TorqueSaveV1 = TorqueSaveData;
export type TorqueSaveV3 = TorqueSaveData;

export function createDefaultTorqueSave(): TorqueSaveData {
	return {
		schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
		selectedVehicleId: 'buggy_mk1',
		unlockedVehicles: ['buggy_mk1'],
		bestEndlessMeters: 0,
		totalRuns: 0,
		stageRecords: {},
		wallet: createDefaultWallet(),
		gems: 0,
		upgrades: createDefaultAllUpgrades(),
		ownedParts: [],
		equippedParts: [],
		ownedPaints: ['stock'],
		selectedPaints: {},
		recentPurchaseIds: [],
		settings: {
			musicVol: 0.7,
			sfxVol: 0.8,
			screenShake: true,
			touchMode: 'auto',
			haptics: true,
			showGhost: false
		}
	};
}

export function countTotalStars(save: TorqueSaveData): number {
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

function parseTouchMode(raw: unknown): TorqueTouchMode {
	return raw === 'always' || raw === 'off' ? raw : 'auto';
}

function parseOwnedPaints(raw: unknown): TorquePaintId[] {
	const set = new Set<TorquePaintId>(['stock']);
	if (Array.isArray(raw)) {
		for (const item of raw) {
			if (isTorquePaintId(item)) set.add(item);
		}
	}
	return TORQUE_PAINT_ORDER.filter((id) => set.has(id));
}

function parseSelectedPaints(
	raw: unknown,
	owned: readonly TorquePaintId[]
): Partial<Record<VehicleId, TorquePaintId>> {
	if (!isPlainRecord(raw)) return {};
	const ownedSet = new Set<TorquePaintId>(owned);
	const out: Partial<Record<VehicleId, TorquePaintId>> = {};
	for (const [k, v] of Object.entries(raw)) {
		if (isVehicleId(k) && isTorquePaintId(v) && ownedSet.has(v)) out[k] = v;
	}
	return out;
}

export function parseTorqueSave(raw: unknown): TorqueSaveData {
	if (!isPlainRecord(raw)) return createDefaultTorqueSave();
	const rawVer = typeof raw.schemaVersion === 'number' ? Math.floor(raw.schemaVersion) : 1;
	const isLegacy = rawVer < 3;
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
	const ownedParts = sanitizeOwnedParts(raw.ownedParts);
	const equippedParts = sanitizeEquippedParts(raw.equippedParts, ownedParts);
	const ownedPaints = parseOwnedPaints(raw.ownedPaints);
	const selectedPaints = parseSelectedPaints(raw.selectedPaints, ownedPaints);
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
		wallet: normalizeWallet(raw.wallet),
		gems: Math.floor(boundedNum(raw.gems, 0, 1_000_000, 0)),
		upgrades: sanitizeAllUpgrades(raw.upgrades, isLegacy),
		ownedParts,
		equippedParts,
		ownedPaints,
		selectedPaints,
		recentPurchaseIds: sanitizePurchaseIdList(raw.recentPurchaseIds),
		settings: {
			musicVol: boundedNum(settingsRaw.musicVol, 0, 1, 0.7),
			sfxVol: boundedNum(settingsRaw.sfxVol, 0, 1, 0.8),
			screenShake: settingsRaw.screenShake !== false,
			touchMode: parseTouchMode(settingsRaw.touchMode),
			haptics: settingsRaw.haptics !== false,
			showGhost: settingsRaw.showGhost === true
		}
	};
}

/**
 * Merges incoming state against existing cloud state monotonically while keeping
 * economy `wallet`, `gems`, `upgrades`, `ownedParts`, `ownedPaints`, and `unlockedVehicles`
 * strictly server-authoritative.
 */
export function mergeTorqueSaves(local: TorqueSaveData, cloud: TorqueSaveData): TorqueSaveData {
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
	const unlocked = resolveUnlocked(totalStars, cloud.unlockedVehicles);
	const equipped = sanitizeEquippedParts(local.equippedParts, cloud.ownedParts);
	const selectedPaints = parseSelectedPaints(local.selectedPaints, cloud.ownedPaints);
	return {
		schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
		selectedVehicleId: unlocked.includes(local.selectedVehicleId)
			? local.selectedVehicleId
			: 'buggy_mk1',
		unlockedVehicles: unlocked,
		bestEndlessMeters: Math.max(local.bestEndlessMeters, cloud.bestEndlessMeters),
		totalRuns: Math.max(local.totalRuns, cloud.totalRuns),
		stageRecords: mergedRecs,
		wallet: cloud.wallet,
		gems: cloud.gems,
		upgrades: cloud.upgrades,
		ownedParts: cloud.ownedParts,
		equippedParts: equipped,
		ownedPaints: cloud.ownedPaints,
		selectedPaints,
		recentPurchaseIds: cloud.recentPurchaseIds,
		settings: local.settings
	};
}

export function withRecordedPurchaseId(save: TorqueSaveData, purchaseId: string): TorqueSaveData {
	return {
		...save,
		recentPurchaseIds: appendPurchaseId(save.recentPurchaseIds, purchaseId)
	};
}

export function extractTorqueMetrics(save: TorqueSaveData): UnifiedGameMetrics {
	const stars = countTotalStars(save);
	const starTier = stars >= 28 ? 3 : stars >= 12 ? 2 : stars >= 3 ? 1 : 0;
	return {
		bestScore:
			save.bestEndlessMeters > 0 ? `${save.bestEndlessMeters}m` : stars > 0 ? `${stars}★` : null,
		stars: starTier,
		unlockedLevel: Math.min(14, Math.max(1, Object.keys(save.stageRecords).length + 1)),
		plays: save.totalRuns,
		lastPlayed: null
	};
}

export function summarizeTorqueSave(save: TorqueSaveData): string {
	const stars = countTotalStars(save);
	return stars > 0 || save.bestEndlessMeters > 0
		? `${stars} / 42★ · Best ${save.bestEndlessMeters}m`
		: 'Ready to drive';
}

export const torqueTrialsSaveDescriptor: GameSaveDescriptor<TorqueSaveData> = {
	slug: 'torque-trials',
	schemaVersion: TORQUE_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultTorqueSave,
	parse: parseTorqueSave,
	merge: mergeTorqueSaves,
	summarize: summarizeTorqueSave,
	extractMetrics: extractTorqueMetrics
};
