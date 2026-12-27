import { ARENA_CODE, isShooterArenaId, SHOOTER_ARENAS } from '#lib/games/shooter/game/arenas.js';
import { createZeroShooterUpgrades } from '#lib/games/shooter/game/armory-catalog.js';
import {
	bestShooterRank,
	computeShooterRank,
	evaluateShooterMedal,
	formatShooterScore,
	isShooterRank,
	SHOOTER_MAX_SESSION_MS
} from '#lib/games/shooter/game/rules.js';
import type {
	ShooterArenaId,
	ShooterFireMode,
	ShooterMedal,
	ShooterRank
} from '#lib/games/shooter/game/types.js';
import { isWeaponId, STARTER_WEAPON_ORDER } from '#lib/games/shooter/game/weapons.js';
import {
	mergeShooterEconomy,
	normalizeShooterLoadout,
	normalizeShooterUpgrades,
	normalizeUnlockedWeapons
} from '#lib/games/shooter/progression/economy.js';
import type {
	ShooterArenaRecord,
	ShooterRunReport,
	ShooterSaveData
} from '#lib/games/shooter/progression/types.js';
import { createDefaultWallet, normalizeWallet } from '#lib/platform/progression/economy.js';
import { SHOOTER_MAX_LEVEL } from '#lib/games/shooter/game/armory-catalog.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const SHOOTER_SAVE_SCHEMA_VERSION = 3;
export const SHOOTER_MAX_SCORE = 5_000_000;

const MEDAL_RANK: Readonly<Record<ShooterMedal, number>> = {
	none: 0,
	bronze: 1,
	silver: 2,
	gold: 3
};

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
	const n = Math.floor(raw);
	return n < min ? min : n > max ? max : n;
}

function parseMedal(raw: unknown): ShooterMedal {
	return raw === 'gold' || raw === 'silver' || raw === 'bronze' ? raw : 'none';
}

export function bestShooterMedal(a: ShooterMedal, b: ShooterMedal): ShooterMedal {
	return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

function parseRank(raw: unknown): ShooterRank {
	return isShooterRank(raw) ? raw : 'none';
}

function parseFireMode(raw: unknown): ShooterFireMode {
	return raw === 'manual' ? 'manual' : 'auto';
}

function createEmptyRecord(): ShooterArenaRecord {
	return { bestScore: 0, bestWave: 1, bestKills: 0, medal: 'none', bestRank: 'none', runs: 0 };
}

function parseArenaRecord(raw: unknown, arenaId: ShooterArenaId): ShooterArenaRecord {
	const rec = isPlainRecord(raw) ? raw : {};
	const bestScore = clampInt(rec.bestScore, 0, SHOOTER_MAX_SCORE, 0);
	const derivedMedal = bestScore > 0 ? evaluateShooterMedal(bestScore, arenaId) : 'none';
	return {
		bestScore,
		bestWave: clampInt(rec.bestWave, 1, 200, 1),
		bestKills: clampInt(rec.bestKills, 0, 50_000, 0),
		medal: bestShooterMedal(parseMedal(rec.medal), derivedMedal),
		bestRank: parseRank(rec.bestRank),
		runs: clampInt(rec.runs, 0, 1_000_000, 0)
	};
}

export function createDefaultShooterSave(): ShooterSaveData {
	return {
		schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
		selectedArenaId: 'warehouse',
		selectedWeaponId: 'pistol',
		fireMode: 'auto',
		muted: false,
		records: {
			warehouse: createEmptyRecord(),
			foundry: createEmptyRecord(),
			reactor: createEmptyRecord(),
			courtyard: createEmptyRecord()
		},
		wallet: createDefaultWallet(),
		unlockedWeapons: [...STARTER_WEAPON_ORDER],
		loadout: [...STARTER_WEAPON_ORDER],
		upgrades: createZeroShooterUpgrades(),
		recentPurchaseIds: []
	};
}

export function parseShooterSave(raw: unknown): ShooterSaveData {
	const defaults = createDefaultShooterSave();
	if (!isPlainRecord(raw)) return defaults;
	const rawRecords = isPlainRecord(raw.records) ? raw.records : {};
	const unlockedWeapons = normalizeUnlockedWeapons(raw.unlockedWeapons);
	const loadout = normalizeShooterLoadout(raw.loadout, unlockedWeapons);
	const rawWeapon = isWeaponId(raw.selectedWeaponId)
		? raw.selectedWeaponId
		: defaults.selectedWeaponId;
	const selectedWeaponId = unlockedWeapons.includes(rawWeapon) ? rawWeapon : loadout[0];
	return {
		schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
		selectedArenaId: isShooterArenaId(raw.selectedArenaId)
			? raw.selectedArenaId
			: defaults.selectedArenaId,
		selectedWeaponId,
		fireMode: parseFireMode(raw.fireMode),
		muted: raw.muted === true,
		records: {
			warehouse: parseArenaRecord(rawRecords.warehouse, 'warehouse'),
			foundry: parseArenaRecord(rawRecords.foundry, 'foundry'),
			reactor: parseArenaRecord(rawRecords.reactor, 'reactor'),
			courtyard: parseArenaRecord(rawRecords.courtyard, 'courtyard')
		},
		wallet: raw.wallet ? normalizeWallet(raw.wallet, SHOOTER_MAX_LEVEL) : createDefaultWallet(),
		unlockedWeapons,
		loadout,
		upgrades: normalizeShooterUpgrades(raw.upgrades),
		recentPurchaseIds: Array.isArray(raw.recentPurchaseIds)
			? raw.recentPurchaseIds.filter((x): x is string => typeof x === 'string').slice(-30)
			: []
	};
}

function mergeArenaRecord(a: ShooterArenaRecord, b: ShooterArenaRecord): ShooterArenaRecord {
	return {
		bestScore: Math.max(a.bestScore, b.bestScore),
		bestWave: Math.max(a.bestWave, b.bestWave),
		bestKills: Math.max(a.bestKills, b.bestKills),
		medal: bestShooterMedal(a.medal, b.medal),
		bestRank: bestShooterRank(a.bestRank, b.bestRank),
		runs: Math.max(a.runs, b.runs)
	};
}

export function mergeShooterSaves(local: ShooterSaveData, cloud: ShooterSaveData): ShooterSaveData {
	const econ = mergeShooterEconomy(local, cloud);
	return {
		schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
		selectedArenaId: local.selectedArenaId,
		selectedWeaponId: econ.unlockedWeapons.includes(local.selectedWeaponId)
			? local.selectedWeaponId
			: econ.loadout[0],
		fireMode: local.fireMode,
		muted: local.muted,
		records: {
			warehouse: mergeArenaRecord(local.records.warehouse, cloud.records.warehouse),
			foundry: mergeArenaRecord(local.records.foundry, cloud.records.foundry),
			reactor: mergeArenaRecord(local.records.reactor, cloud.records.reactor),
			courtyard: mergeArenaRecord(local.records.courtyard, cloud.records.courtyard)
		},
		...econ
	};
}

export function recordShooterRun(
	save: ShooterSaveData,
	run: ShooterRunReport
): {
	readonly save: ShooterSaveData;
	readonly medal: ShooterMedal;
	readonly rank: ShooterRank;
	readonly isNewBest: boolean;
} {
	const safeScore = clampInt(run.score, 0, SHOOTER_MAX_SCORE, 0);
	const safeWave = clampInt(run.wave, 1, 200, 1);
	const safeWavesCleared = clampInt(run.wavesCleared, 0, safeWave, 0);
	const safeKills = clampInt(run.kills, 0, 50_000, 0);
	const safeShotsFired = clampInt(run.shotsFired, 0, 100_000, 0);
	const safeShotsHit = clampInt(run.shotsHit, 0, safeShotsFired, 0);
	const accuracyPct =
		safeShotsFired > 0 ? Math.min(100, Math.round((safeShotsHit / safeShotsFired) * 100)) : 0;
	const peakCombo = clampInt(run.peakCombo ?? 0, 0, 20, 0);
	const prev = save.records[run.arenaId];
	const medal = evaluateShooterMedal(safeScore, run.arenaId);
	const rank = computeShooterRank({
		wave: safeWave,
		wavesCleared: safeWavesCleared,
		accuracyPct,
		peakCombo,
		kills: safeKills
	});
	const isNewBest = safeScore > prev.bestScore;
	const nextRecord: ShooterArenaRecord = {
		bestScore: Math.max(prev.bestScore, safeScore),
		bestWave: Math.max(prev.bestWave, safeWave),
		bestKills: Math.max(prev.bestKills, safeKills),
		medal: bestShooterMedal(prev.medal, medal),
		bestRank: bestShooterRank(prev.bestRank, rank),
		runs: prev.runs + 1
	};
	return {
		save: {
			...save,
			schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
			selectedArenaId: run.arenaId,
			records: {
				...save.records,
				[run.arenaId]: nextRecord
			}
		},
		medal,
		rank,
		isNewBest
	};
}

export function extractShooterMetrics(
	save: ShooterSaveData,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	let bestScore = 0;
	let stars = 0;
	let bestWave = 1;
	let runs = 0;
	for (const arena of SHOOTER_ARENAS) {
		const rec = save.records[arena.id];
		if (rec.bestScore > bestScore) bestScore = rec.bestScore;
		if (rec.bestWave > bestWave) bestWave = rec.bestWave;
		stars += MEDAL_RANK[rec.medal];
		runs += rec.runs;
	}
	return {
		bestScore: bestScore > 0 ? formatShooterScore(bestScore) : null,
		stars,
		unlockedLevel: bestWave,
		plays: runs,
		lastPlayed
	};
}

export const shooterSaveDescriptor: GameSaveDescriptor<ShooterSaveData> = {
	slug: 'shooter',
	schemaVersion: SHOOTER_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultShooterSave,
	parse: parseShooterSave,
	merge: mergeShooterSaves,
	summarize: (save) => {
		const metrics = extractShooterMetrics(save);
		return metrics.bestScore
			? `Best ${metrics.bestScore} · Wave ${metrics.unlockedLevel}`
			: 'Ready to deploy';
	},
	extractMetrics: (save) => extractShooterMetrics(save)
};

export function createShooterScoreSubmission(
	run: ShooterRunReport & { readonly runToken?: string }
): GameScoreSubmission {
	const safeScore = clampInt(run.score, 0, SHOOTER_MAX_SCORE, 0);
	const safeWave = clampInt(run.wave, 1, 200, 1);
	const safeWavesCleared = clampInt(run.wavesCleared, 0, safeWave, 0);
	const safeKills = clampInt(run.kills, 0, 50_000, 0);
	const safeCritKills = clampInt(run.critKills, 0, safeKills, 0);
	const safeBarrelKills = clampInt(run.barrelKills, 0, safeKills, 0);
	const safeShotsFired = clampInt(run.shotsFired, 0, 100_000, 0);
	const safeShotsHit = clampInt(run.shotsHit, 0, safeShotsFired, 0);
	const safeDurationMs = clampInt(run.durationMs, 1, SHOOTER_MAX_SESSION_MS, 1);
	const safePeakCombo = clampInt(run.peakCombo ?? 0, 0, 20, 0);
	const accuracyPct =
		safeShotsFired > 0 ? Math.min(100, Math.round((safeShotsHit / safeShotsFired) * 100)) : 0;
	const medal = evaluateShooterMedal(safeScore, run.arenaId);
	const rank = computeShooterRank({
		wave: safeWave,
		wavesCleared: safeWavesCleared,
		accuracyPct,
		peakCombo: safePeakCombo,
		kills: safeKills
	});
	const arenaIdx = ARENA_CODE[run.arenaId];

	return {
		boardKey: run.arenaId,
		direction: 'desc',
		value: safeScore,
		formattedValue: formatShooterScore(safeScore),
		...(run.runToken ? { runToken: run.runToken } : {}),
		replay: [
			arenaIdx,
			safeDurationMs,
			safeWavesCleared,
			safeKills,
			safeCritKills,
			safeBarrelKills,
			safeShotsFired
		],
		meta: {
			arenaId: run.arenaId,
			wave: safeWave,
			wavesCleared: safeWavesCleared,
			kills: safeKills,
			critKills: safeCritKills,
			barrelKills: safeBarrelKills,
			durationMs: safeDurationMs,
			accuracyPct,
			medal,
			...(run.peakCombo !== undefined ? { peakCombo: safePeakCombo, rank } : {})
		}
	};
}
