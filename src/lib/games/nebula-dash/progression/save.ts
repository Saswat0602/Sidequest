import {
	DIFFICULTY_ORDER,
	getDifficultyIndex,
	getShipIndex,
	isDifficultyId,
	isShipClassId
} from '#lib/games/nebula-dash/game/catalog.js';
import {
	evaluateNebulaMedal,
	formatNebulaScore,
	NEBULA_MAX_SCORE
} from '#lib/games/nebula-dash/game/rules.js';
import type { DifficultyId, NebulaMedal } from '#lib/games/nebula-dash/game/types.js';
import type {
	NebulaDifficultyRecord,
	NebulaRunReport,
	NebulaSaveData
} from '#lib/games/nebula-dash/progression/types.js';
import type {
	GameSaveDescriptor,
	GameScoreSubmission,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const NEBULA_SAVE_SCHEMA_VERSION = 1;

const MEDAL_RANK: Readonly<Record<NebulaMedal, number>> = {
	none: 0,
	bronze: 1,
	silver: 2,
	gold: 3
};

export function bestNebulaMedal(a: NebulaMedal, b: NebulaMedal): NebulaMedal {
	return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

function createEmptyRecord(): NebulaDifficultyRecord {
	return { bestScore: 0, bestSector: 1, bestKills: 0, victories: 0, medal: 'none', runs: 0 };
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
	const n = Math.floor(raw);
	return n < min ? min : n > max ? max : n;
}

function parseMedal(raw: unknown): NebulaMedal {
	return raw === 'bronze' || raw === 'silver' || raw === 'gold' ? raw : 'none';
}

function parseDifficultyRecord(raw: unknown, diff: DifficultyId): NebulaDifficultyRecord {
	if (!isPlainRecord(raw)) return createEmptyRecord();
	const bestScore = clampInt(raw.bestScore, 0, NEBULA_MAX_SCORE, 0);
	const derivedMedal = bestScore > 0 ? evaluateNebulaMedal(bestScore, diff) : 'none';
	return {
		bestScore,
		bestSector: clampInt(raw.bestSector, 1, 50, 1),
		bestKills: clampInt(raw.bestKills, 0, 25_000, 0),
		victories: clampInt(raw.victories, 0, 10_000, 0),
		medal: bestNebulaMedal(parseMedal(raw.medal), derivedMedal),
		runs: clampInt(raw.runs, 0, 100_000, 0)
	};
}

export function createDefaultNebulaSave(): NebulaSaveData {
	return {
		schemaVersion: NEBULA_SAVE_SCHEMA_VERSION,
		selectedShipId: 'valkyrie',
		selectedDifficulty: 'ace',
		autoFire: true,
		muted: false,
		records: {
			veteran: createEmptyRecord(),
			ace: createEmptyRecord(),
			nightmare: createEmptyRecord()
		}
	};
}

export function parseNebulaSave(raw: unknown): NebulaSaveData {
	if (!isPlainRecord(raw)) return createDefaultNebulaSave();
	const recs = isPlainRecord(raw.records) ? raw.records : {};
	const bossRushBestScore = clampInt(raw.bossRushBestScore, 0, NEBULA_MAX_SCORE, 0);
	const bossRushVictories = clampInt(raw.bossRushVictories, 0, 10_000, 0);
	return {
		schemaVersion: NEBULA_SAVE_SCHEMA_VERSION,
		selectedShipId: isShipClassId(raw.selectedShipId) ? raw.selectedShipId : 'valkyrie',
		selectedDifficulty: isDifficultyId(raw.selectedDifficulty) ? raw.selectedDifficulty : 'ace',
		autoFire: raw.autoFire !== false,
		muted: raw.muted === true,
		records: {
			veteran: parseDifficultyRecord(recs.veteran, 'veteran'),
			ace: parseDifficultyRecord(recs.ace, 'ace'),
			nightmare: parseDifficultyRecord(recs.nightmare, 'nightmare')
		},
		...(bossRushBestScore > 0 ? { bossRushBestScore } : {}),
		...(bossRushVictories > 0 ? { bossRushVictories } : {})
	};
}

function mergeRecord(
	local: NebulaDifficultyRecord,
	cloud: NebulaDifficultyRecord,
	diff: DifficultyId
): NebulaDifficultyRecord {
	const bestScore = Math.max(local.bestScore, cloud.bestScore);
	const derivedMedal = bestScore > 0 ? evaluateNebulaMedal(bestScore, diff) : 'none';
	return {
		bestScore,
		bestSector: Math.max(local.bestSector, cloud.bestSector),
		bestKills: Math.max(local.bestKills, cloud.bestKills),
		victories: Math.max(local.victories, cloud.victories),
		medal: bestNebulaMedal(bestNebulaMedal(local.medal, cloud.medal), derivedMedal),
		runs: Math.max(local.runs, cloud.runs)
	};
}

export function mergeNebulaSaves(local: NebulaSaveData, cloud: NebulaSaveData): NebulaSaveData {
	const bossRushBestScore = Math.max(local.bossRushBestScore ?? 0, cloud.bossRushBestScore ?? 0);
	const bossRushVictories = Math.max(local.bossRushVictories ?? 0, cloud.bossRushVictories ?? 0);
	return {
		schemaVersion: NEBULA_SAVE_SCHEMA_VERSION,
		selectedShipId: local.selectedShipId,
		selectedDifficulty: local.selectedDifficulty,
		autoFire: local.autoFire,
		muted: local.muted,
		records: {
			veteran: mergeRecord(local.records.veteran, cloud.records.veteran, 'veteran'),
			ace: mergeRecord(local.records.ace, cloud.records.ace, 'ace'),
			nightmare: mergeRecord(local.records.nightmare, cloud.records.nightmare, 'nightmare')
		},
		...(bossRushBestScore > 0 ? { bossRushBestScore } : {}),
		...(bossRushVictories > 0 ? { bossRushVictories } : {})
	};
}

export function recordNebulaRun(
	save: NebulaSaveData,
	report: NebulaRunReport
): { readonly save: NebulaSaveData; readonly medal: NebulaMedal; readonly isNewBest: boolean } {
	const score = clampInt(report.score, 0, NEBULA_MAX_SCORE, 0);
	const medal = evaluateNebulaMedal(score, report.difficulty);
	if (report.bossRush) {
		const prevBest = save.bossRushBestScore ?? 0;
		const nextBest = Math.max(prevBest, score);
		const nextWins = (save.bossRushVictories ?? 0) + (report.victory ? 1 : 0);
		return {
			save: {
				...save,
				...(nextBest > 0 ? { bossRushBestScore: nextBest } : {}),
				...(nextWins > 0 ? { bossRushVictories: nextWins } : {})
			},
			medal,
			isNewBest: score > prevBest
		};
	}
	const prev = save.records[report.difficulty];
	const sector = clampInt(report.sectorReached, 1, 50, 1);
	const kills = clampInt(report.kills, 0, 25_000, 0);
	const isNewBest = score > prev.bestScore;
	const nextRecord: NebulaDifficultyRecord = {
		bestScore: Math.max(prev.bestScore, score),
		bestSector: Math.max(prev.bestSector, sector),
		bestKills: Math.max(prev.bestKills, kills),
		victories: prev.victories + (report.victory ? 1 : 0),
		medal: bestNebulaMedal(prev.medal, medal),
		runs: prev.runs + 1
	};
	return {
		save: {
			...save,
			records: {
				...save.records,
				[report.difficulty]: nextRecord
			}
		},
		medal,
		isNewBest
	};
}

export function extractNebulaMetrics(save: NebulaSaveData): UnifiedGameMetrics {
	let bestScore = 0;
	let bestSector = 1;
	let stars = 0;
	let plays = 0;
	for (let i = 0; i < DIFFICULTY_ORDER.length; i += 1) {
		const rec = save.records[DIFFICULTY_ORDER[i]];
		if (rec.bestScore > bestScore) bestScore = rec.bestScore;
		if (rec.bestSector > bestSector) bestSector = rec.bestSector;
		stars = Math.max(stars, MEDAL_RANK[rec.medal]);
		plays += rec.runs;
	}
	return {
		bestScore: bestScore > 0 ? formatNebulaScore(bestScore) : null,
		stars,
		unlockedLevel: bestSector,
		plays,
		lastPlayed: null
	};
}

export function summarizeNebulaSave(save: NebulaSaveData): string {
	const metrics = extractNebulaMetrics(save);
	if (!metrics.bestScore) return 'No sorties logged';
	return `Best ${metrics.bestScore} · Sector ${metrics.unlockedLevel}`;
}

export function createNebulaScoreSubmission(
	report: NebulaRunReport,
	runToken?: string
): GameScoreSubmission {
	const score = clampInt(report.score, 0, NEBULA_MAX_SCORE, 0);
	const isBossRush = report.bossRush === true;
	const sectorReached = clampInt(report.sectorReached, 1, isBossRush ? 3 : 50, 1);
	const kills = clampInt(report.kills, 0, 25_000, 0);
	const elitesDestroyed = clampInt(report.elitesDestroyed, 0, kills, 0);
	const bossesDefeated = clampInt(report.bossesDefeated, 0, isBossRush ? 3 : 30, 0);
	const durationMs = clampInt(report.durationMs, 0, 7_200_000, 0);
	const maxComboX10 = clampInt(Math.round(report.maxCombo * 10), 10, 60, 10);
	const medal = evaluateNebulaMedal(score, report.difficulty);
	const replay = isBossRush
		? ([
				getDifficultyIndex(report.difficulty),
				getShipIndex(report.startShip),
				durationMs,
				sectorReached,
				kills,
				bossesDefeated,
				maxComboX10,
				1
			] as const)
		: ([
				getDifficultyIndex(report.difficulty),
				getShipIndex(report.startShip),
				durationMs,
				sectorReached,
				kills,
				bossesDefeated,
				maxComboX10
			] as const);

	return {
		boardKey: isBossRush ? 'boss-rush' : report.difficulty,
		direction: 'desc',
		value: score,
		formattedValue: formatNebulaScore(score),
		runToken,
		replay,
		meta: {
			mode: isBossRush ? 'boss-rush' : 'campaign',
			bossRush: isBossRush,
			difficulty: report.difficulty,
			startShip: report.startShip,
			sector: sectorReached,
			sectorReached,
			kills,
			elitesDestroyed,
			bossesDefeated,
			maxComboX10,
			durationMs,
			victory: report.victory,
			medal
		}
	};
}

export const nebulaSaveDescriptor: GameSaveDescriptor<NebulaSaveData> = {
	slug: 'nebula-dash',
	schemaVersion: NEBULA_SAVE_SCHEMA_VERSION,
	createDefault: createDefaultNebulaSave,
	parse: parseNebulaSave,
	merge: mergeNebulaSaves,
	summarize: summarizeNebulaSave,
	extractMetrics: extractNebulaMetrics
};
