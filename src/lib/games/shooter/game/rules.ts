import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import type { EnemyKind, ShooterArenaId, ShooterMedal } from '#lib/games/shooter/game/types.js';
import { ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';

export const SHOOTER_MIN_RUN_DURATION_MS = 6_000;
export const SHOOTER_MAX_SESSION_MS = 3_600_000;
export const SHOOTER_MAX_COMBO_MULTIPLIER = 2.0;
export const SHOOTER_CRIT_SCORE_BONUS = 90;
export const SHOOTER_BARREL_SCORE_BONUS = 110;

export function createMulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export interface WaveRoster {
	readonly rushers: number;
	readonly troopers: number;
	readonly bruisers: number;
}

export function computeWaveRoster(wave: number): WaveRoster {
	const clamped = Math.max(1, Math.min(99, Math.floor(wave)));
	const rushers = Math.min(18, 3 + clamped * 2);
	const troopers = clamped >= 2 ? Math.min(12, Math.floor(clamped * 1.15)) : 1;
	const bruisers = clamped >= 3 ? Math.min(6, Math.floor((clamped - 1) / 2)) : 0;
	return { rushers, troopers, bruisers };
}

export function computeWaveTotalEnemies(wave: number): number {
	const roster = computeWaveRoster(wave);
	return roster.rushers + roster.troopers + roster.bruisers;
}

export function computeComboMultiplier(comboCount: number): number {
	const clamped = Math.max(0, Math.min(20, comboCount));
	return Math.min(SHOOTER_MAX_COMBO_MULTIPLIER, 1 + clamped * 0.05);
}

export function computeWaveClearBonus(waveCleared: number): number {
	return Math.min(1_500, 180 + Math.max(1, waveCleared) * 45);
}

export function evaluateShooterMedal(score: number, arenaId: ShooterArenaId): ShooterMedal {
	const { parMedals } = getShooterArena(arenaId);
	if (score >= parMedals.gold) return 'gold';
	if (score >= parMedals.silver) return 'silver';
	if (score >= parMedals.bronze) return 'bronze';
	return 'none';
}

export function formatShooterScore(score: number): string {
	return Math.max(0, Math.round(score)).toLocaleString('en-US');
}

export function computeMinimumShooterRunMs(wavesCleared: number): number {
	return Math.max(SHOOTER_MIN_RUN_DURATION_MS, Math.min(30, wavesCleared) * 2_500);
}

/**
 * Computes the strict mathematical score ceiling for server anti-cheat verification
 * from verified waves cleared, kills, crit kills, barrel kills, and run duration.
 */
export function computeShooterMaxPlausibleScore(
	durationMs: number,
	wavesCleared: number,
	kills: number,
	critKills: number,
	barrelKills: number
): number {
	const maxWaveBonus = (() => {
		let sum = 0;
		const safeWaves = Math.max(0, Math.min(200, Math.floor(wavesCleared)));
		for (let w = 1; w <= safeWaves; w++) {
			sum += computeWaveClearBonus(w);
		}
		return sum;
	})();

	const maxBaseKillPoints = Math.round(
		ENEMY_SPECS.bruiser.scoreValue * SHOOTER_MAX_COMBO_MULTIPLIER
	);
	const killScoreCap = Math.max(0, kills) * maxBaseKillPoints;
	const critCap = Math.max(0, Math.min(kills, critKills)) * SHOOTER_CRIT_SCORE_BONUS;
	const barrelCap = Math.max(0, Math.min(kills, barrelKills)) * SHOOTER_BARREL_SCORE_BONUS;
	const speedPacingCap = Math.ceil(Math.max(1, durationMs) / 1000) * 900;

	return Math.min(speedPacingCap + maxWaveBonus, killScoreCap + critCap + barrelCap + maxWaveBonus);
}

export function pickNextWaveEnemyKind(
	remaining: { rushers: number; troopers: number; bruisers: number },
	rng: () => number
): EnemyKind | null {
	const total = remaining.rushers + remaining.troopers + remaining.bruisers;
	if (total <= 0) return null;
	const roll = rng() * total;
	if (roll < remaining.rushers) {
		remaining.rushers -= 1;
		return 'rusher';
	}
	if (roll < remaining.rushers + remaining.troopers) {
		remaining.troopers -= 1;
		return 'trooper';
	}
	remaining.bruisers -= 1;
	return 'bruiser';
}
