import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import {
	SW_MAX_CLASSIC_PCT,
	SW_MAX_DIAMONDS,
	SW_MAX_ENDLESS_METERS,
	SW_VALID_WORLD_IDS
} from '#lib/games/space-waves/game/rules.js';
import {
	createDefaultSaveData,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG
} from '#lib/games/space-waves/progression/economy.js';
import type { SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';

export type { SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';

export const SPACE_WAVES_SAVE_SCHEMA_VERSION = 1;

const VALID_ARROWS = new Set(SW_ARROW_CATALOG.map((a) => a.id));
const VALID_TRAILS = new Set(SW_TRAIL_CATALOG.map((t) => t.id));
const VALID_COLORS = new Set(SW_COLOR_CATALOG.map((c) => c.id));
const VALID_WORLDS = new Set(SW_VALID_WORLD_IDS);

function sanitizePctMap(raw: unknown): Record<string, number> {
	const out: Record<string, number> = {};
	if (!isPlainRecord(raw)) return out;
	let count = 0;
	for (const [k, v] of Object.entries(raw)) {
		if (count >= 120) break;
		if (!/^[a-z0-9_-]{1,32}$/i.test(k)) continue;
		if (typeof v !== 'number' || !Number.isFinite(v)) continue;
		out[k] = Math.max(0, Math.min(SW_MAX_CLASSIC_PCT, Math.floor(v)));
		count += 1;
	}
	return out;
}

function sanitizeBoolMap(raw: unknown): Record<string, boolean> {
	const out: Record<string, boolean> = {};
	if (!isPlainRecord(raw)) return out;
	let count = 0;
	for (const [k, v] of Object.entries(raw)) {
		if (count >= 240) break;
		if (!/^[a-z0-9_:@-]{1,64}$/i.test(k)) continue;
		if (v === true) {
			out[k] = true;
			count += 1;
		}
	}
	return out;
}

function sanitizeOwned(raw: unknown, allowed: ReadonlySet<string>, fallback: string): string[] {
	const out = new Set<string>([fallback]);
	if (Array.isArray(raw)) {
		for (const item of raw) {
			if (typeof item === 'string' && allowed.has(item)) out.add(item);
		}
	}
	return [...out];
}

function clampUnit(value: unknown, fallback: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	return Math.max(0, Math.min(1, value));
}

export function createDefaultSpaceWavesSave(): SpaceWavesSaveData {
	return createDefaultSaveData();
}

export function parseSpaceWavesSave(raw: unknown): SpaceWavesSaveData {
	const def = createDefaultSaveData();
	if (!isPlainRecord(raw)) return def;

	const diamonds =
		typeof raw.diamonds === 'number' && Number.isFinite(raw.diamonds)
			? Math.max(0, Math.min(SW_MAX_DIAMONDS, Math.floor(raw.diamonds)))
			: 0;
	const endlessBestMeters =
		typeof raw.endlessBestMeters === 'number' && Number.isFinite(raw.endlessBestMeters)
			? Math.max(0, Math.min(SW_MAX_ENDLESS_METERS, Math.floor(raw.endlessBestMeters)))
			: 0;
	const raceWins =
		typeof raw.raceWins === 'number' && Number.isFinite(raw.raceWins)
			? Math.max(0, Math.min(100_000, Math.floor(raw.raceWins)))
			: 0;

	const worldsSet = new Set<string>(['world1', 'world2', 'world3']);
	if (Array.isArray(raw.unlockedWorlds)) {
		for (const w of raw.unlockedWorlds) {
			if (typeof w === 'string' && VALID_WORLDS.has(w)) worldsSet.add(w);
		}
	}

	const ownedRaw = isPlainRecord(raw.ownedSkins) ? raw.ownedSkins : {};
	const ownedArrows = sanitizeOwned(ownedRaw.arrows, VALID_ARROWS, 'classic');
	const ownedTrails = sanitizeOwned(ownedRaw.trails, VALID_TRAILS, 'solid');
	const ownedColors = sanitizeOwned(ownedRaw.colors, VALID_COLORS, 'cyan');

	const eqRaw = isPlainRecord(raw.equipped) ? raw.equipped : {};
	const eqArrow =
		typeof eqRaw.arrow === 'string' && ownedArrows.includes(eqRaw.arrow) ? eqRaw.arrow : 'classic';
	const eqTrail =
		typeof eqRaw.trail === 'string' && ownedTrails.includes(eqRaw.trail) ? eqRaw.trail : 'solid';
	const eqColor =
		typeof eqRaw.color === 'string' && ownedColors.includes(eqRaw.color) ? eqRaw.color : 'cyan';

	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	const dayRaw = raw.lastDailySpinUtcDay;
	const lastDailySpinUtcDay =
		typeof dayRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayRaw) ? dayRaw : null;

	return {
		schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
		diamonds,
		classicBestPct: sanitizePctMap(raw.classicBestPct),
		classicCleanClear: sanitizeBoolMap(raw.classicCleanClear),
		claimedDiamonds: sanitizeBoolMap(raw.claimedDiamonds),
		endlessBestMeters,
		raceWins,
		unlockedWorlds: [...worldsSet],
		ownedSkins: {
			arrows: ownedArrows,
			trails: ownedTrails,
			colors: ownedColors
		},
		equipped: {
			arrow: eqArrow,
			trail: eqTrail,
			color: eqColor
		},
		lastDailySpinUtcDay,
		settings: {
			musicVol: clampUnit(settingsRaw.musicVol, def.settings.musicVol),
			sfxVol: clampUnit(settingsRaw.sfxVol, def.settings.sfxVol),
			reducedFlash: settingsRaw.reducedFlash === true
		}
	};
}

function mergePctMaps(
	a: Readonly<Record<string, number>>,
	b: Readonly<Record<string, number>>
): Record<string, number> {
	const out: Record<string, number> = { ...b };
	for (const [k, v] of Object.entries(a)) {
		out[k] = Math.max(v, out[k] ?? 0);
	}
	return out;
}

function mergeBoolMaps(
	a: Readonly<Record<string, boolean>>,
	b: Readonly<Record<string, boolean>>
): Record<string, boolean> {
	const out: Record<string, boolean> = { ...b };
	for (const [k, v] of Object.entries(a)) {
		if (v) out[k] = true;
	}
	return out;
}

export function mergeSpaceWavesSaves(
	local: SpaceWavesSaveData,
	cloud: SpaceWavesSaveData
): SpaceWavesSaveData {
	const worlds = new Set<string>([...cloud.unlockedWorlds, ...local.unlockedWorlds]);
	const ownedArrows = new Set<string>([...cloud.ownedSkins.arrows, ...local.ownedSkins.arrows]);
	const ownedTrails = new Set<string>([...cloud.ownedSkins.trails, ...local.ownedSkins.trails]);
	const ownedColors = new Set<string>([...cloud.ownedSkins.colors, ...local.ownedSkins.colors]);
	const latestSpin =
		local.lastDailySpinUtcDay && cloud.lastDailySpinUtcDay
			? local.lastDailySpinUtcDay > cloud.lastDailySpinUtcDay
				? local.lastDailySpinUtcDay
				: cloud.lastDailySpinUtcDay
			: (local.lastDailySpinUtcDay ?? cloud.lastDailySpinUtcDay);

	return {
		schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
		diamonds: Math.max(cloud.diamonds, local.diamonds),
		classicBestPct: mergePctMaps(local.classicBestPct, cloud.classicBestPct),
		classicCleanClear: mergeBoolMaps(local.classicCleanClear, cloud.classicCleanClear),
		claimedDiamonds: mergeBoolMaps(local.claimedDiamonds, cloud.claimedDiamonds),
		endlessBestMeters: Math.max(local.endlessBestMeters, cloud.endlessBestMeters),
		raceWins: Math.max(local.raceWins, cloud.raceWins),
		unlockedWorlds: [...worlds],
		ownedSkins: {
			arrows: [...ownedArrows],
			trails: [...ownedTrails],
			colors: [...ownedColors]
		},
		equipped: {
			arrow: ownedArrows.has(local.equipped.arrow) ? local.equipped.arrow : cloud.equipped.arrow,
			trail: ownedTrails.has(local.equipped.trail) ? local.equipped.trail : cloud.equipped.trail,
			color: ownedColors.has(local.equipped.color) ? local.equipped.color : cloud.equipped.color
		},
		lastDailySpinUtcDay: latestSpin,
		settings: local.settings
	};
}

export function extractSpaceWavesMetrics(save: SpaceWavesSaveData): UnifiedGameMetrics {
	return {
		bestScore: save.endlessBestMeters > 0 ? `${save.endlessBestMeters}m` : null,
		stars: Object.values(save.classicCleanClear).filter(Boolean).length,
		unlockedLevel: Math.max(1, Object.keys(save.classicBestPct).length),
		plays: save.raceWins + Object.keys(save.classicBestPct).length,
		lastPlayed: null
	};
}

export function summarizeSpaceWavesSave(save: SpaceWavesSaveData): string {
	const clears = Object.values(save.classicCleanClear).filter(Boolean).length;
	if (save.endlessBestMeters > 0) {
		return `Best ${save.endlessBestMeters}m · ${clears} clears · ${save.diamonds} ◆`;
	}
	return `${clears} clears · ${save.diamonds} ◆`;
}

export const spaceWavesSaveDescriptor: GameSaveDescriptor<SpaceWavesSaveData> = {
	slug: 'space-waves',
	schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultSpaceWavesSave,
	parse: parseSpaceWavesSave,
	merge: mergeSpaceWavesSaves,
	summarize: summarizeSpaceWavesSave,
	extractMetrics: extractSpaceWavesMetrics
};
