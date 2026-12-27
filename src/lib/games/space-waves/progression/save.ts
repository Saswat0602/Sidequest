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
	SPECIAL_WORLD_ID,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG
} from '#lib/games/space-waves/progression/economy.js';
import {
	levelFromXp,
	SPECIAL_WORLD_UNLOCK_LEVEL,
	SW_LEVEL_MILESTONES,
	type RaceDifficulty
} from '#lib/games/space-waves/progression/leveling.js';
import type {
	DashboardThemeId,
	SpaceWavesSaveData
} from '#lib/games/space-waves/progression/types.js';

export type { SpaceWavesSaveData } from '#lib/games/space-waves/progression/types.js';

export const SPACE_WAVES_SAVE_SCHEMA_VERSION = 2;

const VALID_ARROWS = new Set(SW_ARROW_CATALOG.map((a) => a.id));
const VALID_TRAILS = new Set(SW_TRAIL_CATALOG.map((t) => t.id));
const VALID_COLORS = new Set(SW_COLOR_CATALOG.map((c) => c.id));
const VALID_WORLDS = new Set(SW_VALID_WORLD_IDS);
const VALID_THEMES = new Set<DashboardThemeId>([
	'deep-space',
	'emerald-hex',
	'slate-teal',
	'lava-core',
	'violet-void'
]);
const VALID_RACE_DIFF = new Set<RaceDifficulty>(['easy', 'medium', 'hard']);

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

/**
 * Parses and migrates both `schemaVersion: 1` and `schemaVersion: 2` save payloads
 * cleanly with zero data loss and safe corruption fallback.
 */
export function parseSpaceWavesSave(raw: unknown): SpaceWavesSaveData {
	const def = createDefaultSaveData();
	if (!isPlainRecord(raw)) return def;

	const diamonds =
		typeof raw.diamonds === 'number' && Number.isFinite(raw.diamonds)
			? Math.max(0, Math.min(SW_MAX_DIAMONDS, Math.floor(raw.diamonds)))
			: 0;
	const xp =
		typeof raw.xp === 'number' && Number.isFinite(raw.xp)
			? Math.max(0, Math.min(5_000_000, Math.floor(raw.xp)))
			: 0;
	const playerLevel = levelFromXp(xp).level;
	const endlessBestMeters =
		typeof raw.endlessBestMeters === 'number' && Number.isFinite(raw.endlessBestMeters)
			? Math.max(0, Math.min(SW_MAX_ENDLESS_METERS, Math.floor(raw.endlessBestMeters)))
			: 0;
	const raceWins =
		typeof raw.raceWins === 'number' && Number.isFinite(raw.raceWins)
			? Math.max(0, Math.min(100_000, Math.floor(raw.raceWins)))
			: 0;
	const raceDifficulty: RaceDifficulty =
		typeof raw.raceDifficulty === 'string' &&
		VALID_RACE_DIFF.has(raw.raceDifficulty as RaceDifficulty)
			? (raw.raceDifficulty as RaceDifficulty)
			: 'easy';

	const worldsSet = new Set<string>(['world1', 'world2', 'world3']);
	if (Array.isArray(raw.unlockedWorlds)) {
		for (const w of raw.unlockedWorlds) {
			if (typeof w === 'string' && VALID_WORLDS.has(w)) worldsSet.add(w);
		}
	}
	if (playerLevel >= SPECIAL_WORLD_UNLOCK_LEVEL) worldsSet.add(SPECIAL_WORLD_ID);

	const ownedRaw = isPlainRecord(raw.ownedSkins) ? raw.ownedSkins : {};
	const ownedArrowsSet = new Set(sanitizeOwned(ownedRaw.arrows, VALID_ARROWS, 'classic'));
	const ownedTrailsSet = new Set(sanitizeOwned(ownedRaw.trails, VALID_TRAILS, 'solid'));
	const ownedColorsSet = new Set(sanitizeOwned(ownedRaw.colors, VALID_COLORS, 'cyan'));

	// Ensure milestone cosmetics matching current `playerLevel` are always unlocked.
	for (const m of SW_LEVEL_MILESTONES) {
		if (m.level <= playerLevel) {
			if (m.category === 'arrows') ownedArrowsSet.add(m.itemId);
			else if (m.category === 'trails') ownedTrailsSet.add(m.itemId);
			else ownedColorsSet.add(m.itemId);
		}
	}

	const ownedArrows = [...ownedArrowsSet];
	const ownedTrails = [...ownedTrailsSet];
	const ownedColors = [...ownedColorsSet];

	const eqRaw = isPlainRecord(raw.equipped) ? raw.equipped : {};
	const eqArrow =
		typeof eqRaw.arrow === 'string' && ownedArrowsSet.has(eqRaw.arrow) ? eqRaw.arrow : 'classic';
	const eqTrail =
		typeof eqRaw.trail === 'string' && ownedTrailsSet.has(eqRaw.trail) ? eqRaw.trail : 'solid';
	const eqColor =
		typeof eqRaw.color === 'string' && ownedColorsSet.has(eqRaw.color) ? eqRaw.color : 'cyan';

	const settingsRaw = isPlainRecord(raw.settings) ? raw.settings : {};
	const themeRaw = settingsRaw.themeId;
	const themeId: DashboardThemeId =
		typeof themeRaw === 'string' && VALID_THEMES.has(themeRaw as DashboardThemeId)
			? (themeRaw as DashboardThemeId)
			: 'deep-space';

	const dayRaw = raw.lastDailySpinUtcDay;
	const lastDailySpinUtcDay =
		typeof dayRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayRaw) ? dayRaw : null;

	return {
		schemaVersion: SPACE_WAVES_SAVE_SCHEMA_VERSION,
		diamonds,
		xp,
		playerLevel,
		raceDifficulty,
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
			reducedFlash: settingsRaw.reducedFlash === true,
			screenShake: settingsRaw.screenShake !== false,
			themeId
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
	const xp = Math.max(local.xp, cloud.xp);
	const playerLevel = levelFromXp(xp).level;
	const worlds = new Set<string>([...cloud.unlockedWorlds, ...local.unlockedWorlds]);
	if (playerLevel >= SPECIAL_WORLD_UNLOCK_LEVEL) worlds.add(SPECIAL_WORLD_ID);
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
		xp,
		playerLevel,
		raceDifficulty: local.raceDifficulty,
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
		unlockedLevel: Math.max(save.playerLevel, Object.keys(save.classicBestPct).length),
		plays: save.raceWins + Object.keys(save.classicBestPct).length,
		lastPlayed: null
	};
}

export function summarizeSpaceWavesSave(save: SpaceWavesSaveData): string {
	const clears = Object.values(save.classicCleanClear).filter(Boolean).length;
	if (save.endlessBestMeters > 0) {
		return `Lv.${save.playerLevel} · Best ${save.endlessBestMeters}m · ${clears} clears · ${save.diamonds} ◆`;
	}
	return `Lv.${save.playerLevel} · ${clears} clears · ${save.diamonds} ◆`;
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
