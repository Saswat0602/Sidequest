import { getShooterArena } from '#lib/games/shooter/game/arenas.js';
import type {
	EnemyKind,
	ShooterArenaId,
	ShooterMedal,
	ShooterRank
} from '#lib/games/shooter/game/types.js';
import { ENEMY_SPECS } from '#lib/games/shooter/game/weapons.js';

export const SHOOTER_MIN_RUN_DURATION_MS = 6_000;
export const SHOOTER_MAX_SESSION_MS = 3_600_000;
export const SHOOTER_MAX_COMBO_MULTIPLIER = 2.0;
export const SHOOTER_CRIT_SCORE_BONUS = 90;
export const SHOOTER_BARREL_SCORE_BONUS = 110;
export const BOSS_MINIONS_PER_WAVE = 2;

export function createMulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export type WaveRoster = Record<EnemyKind, number>;
const WAVE_ORDER: readonly EnemyKind[] = [
	'juggernaut',
	'rusher',
	'trooper',
	'sniper',
	'bruiser',
	'shielder',
	'bomber'
];

export function computeWaveRoster(
	wave: number,
	out: WaveRoster = {
		rusher: 0,
		trooper: 0,
		sniper: 0,
		bruiser: 0,
		shielder: 0,
		bomber: 0,
		juggernaut: 0
	}
): WaveRoster {
	const level = Math.max(1, Math.min(99, Math.floor(wave)));
	// Replace existing slots to preserve historical kill totals and the pool cap.
	out.juggernaut = wave % 5 === 0 ? 1 : 0;
	out.bomber = level >= 4 ? Math.min(4, Math.floor(level / 4)) : 0;
	out.shielder = Math.min(3, Math.floor(level / 3));
	const baseTrooper = (level >= 2 ? Math.min(12, Math.floor(level * 1.15)) : 1) - out.shielder;
	out.sniper = level >= 3 ? Math.min(2, Math.floor((level - 1) / 2), Math.max(0, baseTrooper)) : 0;
	out.trooper = baseTrooper - out.sniper;
	out.rusher = Math.min(18, 3 + level * 2) - out.bomber;
	out.bruiser = Math.min(6, Math.floor((level - 1) / 2)) - out.juggernaut;
	return out;
}

export function remainingEnemies(q: WaveRoster): number {
	return q.rusher + q.trooper + q.sniper + q.bruiser + q.shielder + q.bomber + q.juggernaut;
}

export function computeWaveTotalEnemies(wave: number): number {
	return remainingEnemies(computeWaveRoster(wave));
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

const RANK_ORDER: Readonly<Record<ShooterRank, number>> = {
	none: 0,
	C: 1,
	B: 2,
	A: 3,
	S: 4
};

export function isShooterRank(value: unknown): value is ShooterRank {
	return typeof value === 'string' && Object.hasOwn(RANK_ORDER, value);
}

export function bestShooterRank(a: ShooterRank, b: ShooterRank): ShooterRank {
	return RANK_ORDER[a] >= RANK_ORDER[b] ? a : b;
}

export function computeShooterRank(input: {
	readonly wave: number;
	readonly wavesCleared: number;
	readonly accuracyPct: number;
	readonly peakCombo: number;
	readonly kills: number;
}): ShooterRank {
	if (input.kills <= 0) return 'none';
	const safeWave = Math.max(1, input.wave);
	const safeCleared = Math.max(0, input.wavesCleared);
	const safeAcc = Math.max(0, Math.min(100, input.accuracyPct));
	const safeCombo = Math.max(0, Math.min(20, input.peakCombo));
	const wavePts = Math.min(45, safeCleared * 9 + (safeWave > safeCleared ? 2 : 0));
	const accPts = Math.min(30, Math.round(safeAcc * 0.42));
	const comboPts = Math.min(25, safeCombo * 2);
	const rating = wavePts + accPts + comboPts;
	if (rating >= 78) return 'S';
	if (rating >= 55) return 'A';
	if (rating >= 32) return 'B';
	return 'C';
}

export function streakLabelForCount(count: number): string {
	if (count >= 5) return 'RAMPAGE';
	if (count === 4) return 'QUAD KILL';
	if (count === 3) return 'TRIPLE KILL';
	if (count === 2) return 'DOUBLE KILL';
	return '';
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
	const bosses = Math.min(kills, Math.floor((wavesCleared + 1) / 5));
	const bossPremium =
		(ENEMY_SPECS.juggernaut.scoreValue - ENEMY_SPECS.bruiser.scoreValue) *
		SHOOTER_MAX_COMBO_MULTIPLIER;
	const killScoreCap = Math.max(0, kills) * maxBaseKillPoints + bosses * bossPremium;
	const critCap = Math.max(0, Math.min(kills, critKills)) * SHOOTER_CRIT_SCORE_BONUS;
	const barrelCap = Math.max(0, Math.min(kills, barrelKills)) * SHOOTER_BARREL_SCORE_BONUS;
	const speedPacingCap = Math.ceil(Math.max(1, durationMs) / 1000) * 900;

	return Math.min(speedPacingCap + maxWaveBonus, killScoreCap + critCap + barrelCap + maxWaveBonus);
}

export function pickNextWaveEnemyKind(remaining: WaveRoster, rng: () => number): EnemyKind | null {
	const total = remainingEnemies(remaining);
	if (total <= 0) return null;
	let roll = remaining.juggernaut ? 0 : rng() * total;
	for (let i = 0; i < WAVE_ORDER.length; i++) {
		const kind = WAVE_ORDER[i];
		roll -= remaining[kind];
		if (roll < 0) {
			remaining[kind]--;
			return kind;
		}
	}
	return null;
}
