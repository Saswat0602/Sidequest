import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import type { DifficultyId, NebulaMedal } from '#lib/games/nebula-dash/game/types.js';

export const NEBULA_MAX_SCORE = 5_000_000;
export const NEBULA_MIN_RUN_DURATION_MS = 10_000;
export const NEBULA_MAX_SESSION_MS = 7_200_000;

export const NEBULA_MEDAL_THRESHOLDS: Readonly<
	Record<DifficultyId, { readonly bronze: number; readonly silver: number; readonly gold: number }>
> = {
	veteran: { bronze: 8_000, silver: 24_000, gold: 55_000 },
	ace: { bronze: 14_000, silver: 40_000, gold: 90_000 },
	nightmare: { bronze: 22_000, silver: 65_000, gold: 140_000 }
};

export function formatNebulaScore(score: number): string {
	return Math.max(0, Math.floor(score)).toLocaleString('en-US');
}

export function formatNebulaShards(shards: number): string {
	return `${Math.max(0, Math.floor(shards)).toLocaleString('en-US')} SHD`;
}

export type NebulaRankGrade = 'S' | 'A' | 'B' | 'C';

export function computeAccuracyPct(shotsFired: number, shotsHit: number): number {
	if (shotsFired <= 0) return 0;
	const raw = (Math.max(0, shotsHit) / shotsFired) * 100;
	return Math.max(0, Math.min(100, Math.round(raw)));
}

export function evaluateNebulaRankGrade(
	accuracyPct: number,
	maxCombo: number,
	hullHits: number
): NebulaRankGrade {
	const accPts = Math.max(0, Math.min(100, accuracyPct)) * 0.6;
	const comboPts = Math.max(0, Math.min(25, (Math.max(1, maxCombo) - 1) * 8));
	const safetyPts = hullHits <= 0 ? 20 : hullHits <= 2 ? 10 : 0;
	const total = accPts + comboPts + safetyPts;
	if (total >= 82) return 'S';
	if (total >= 62) return 'A';
	if (total >= 40) return 'B';
	return 'C';
}

export function evaluateNebulaMedal(score: number, difficulty: DifficultyId): NebulaMedal {
	const t = NEBULA_MEDAL_THRESHOLDS[difficulty];
	if (score >= t.gold) return 'gold';
	if (score >= t.silver) return 'silver';
	if (score >= t.bronze) return 'bronze';
	return 'none';
}

export function computeMinNebulaRunMs(
	sectorReached: number,
	mode: 'campaign' | 'boss-rush' = 'campaign'
): number {
	const s = Math.max(1, Math.min(50, Math.floor(sectorReached)));
	if (mode === 'boss-rush') {
		return NEBULA_MIN_RUN_DURATION_MS + (Math.min(3, s) - 1) * 10_000;
	}
	return NEBULA_MIN_RUN_DURATION_MS + (s - 1) * 14_000;
}

export function computeNebulaMaxPlausibleScore(
	difficulty: DifficultyId,
	sectorReached: number,
	kills: number,
	bossesDefeated: number,
	durationMs: number
): number {
	const mult = DIFFICULTIES[difficulty].rewardMult;
	const maxKillValue = kills * 900 * 5 * mult;
	const maxBossBonus = bossesDefeated * (4_000 + sectorReached * 1_600) * 5 * mult;
	const maxSectorBonus = sectorReached * 2_000 * mult;
	const maxGrazeAndScrap = (durationMs / 1000) * 420 * mult + 60 * 750;
	const raw = Math.ceil(5_000 + maxKillValue + maxBossBonus + maxSectorBonus + maxGrazeAndScrap);
	return Math.min(NEBULA_MAX_SCORE, raw);
}
