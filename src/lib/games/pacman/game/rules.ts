import { PACMAN_TOTAL_PELLETS } from '#lib/games/pacman/game/maze.js';
import type {
	Direction,
	FruitSpec,
	PacmanMedal,
	SpeedRatios,
	WaveSegment
} from '#lib/games/pacman/game/types.js';

export const PACMAN_BASE_SPEED = 9.5; // tiles/sec at 100%
export const PACMAN_INTRO_DURATION_SEC = 3.8; // matches static intro_jingle.ogg (3.77s)
export const PACMAN_READY_LEVEL_DURATION_SEC = 2.0;
export const PACMAN_READY_RESPAWN_DURATION_SEC = 1.6;
export const PACMAN_DEATH_ANIM_DURATION_SEC = 1.5; // 1.25 * 1.2 progress
export const PACMAN_LEVEL_CLEAR_DURATION_SEC = 2.2;
export const PACMAN_FREEZE_GHOST_EAT_SEC = 0.85;
export const PACMAN_EXTRA_LIFE_SCORE = 10_000;
export const PACMAN_MAX_SCORE = 3_333_360;

/** Strict 1980 arcade tie-breaking order: UP > LEFT > DOWN > RIGHT */
export const DIR_PRIORITY: readonly Exclude<Direction, 'NONE'>[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];

export const DIR_DX: Readonly<Record<Direction, number>> = {
	NONE: 0,
	UP: 0,
	LEFT: -1,
	DOWN: 0,
	RIGHT: 1
};

export const DIR_DY: Readonly<Record<Direction, number>> = {
	NONE: 0,
	UP: -1,
	LEFT: 0,
	DOWN: 1,
	RIGHT: 0
};

export const OPPOSITE_DIR: Readonly<Record<Direction, Direction>> = {
	NONE: 'NONE',
	UP: 'DOWN',
	DOWN: 'UP',
	LEFT: 'RIGHT',
	RIGHT: 'LEFT'
};

export const FRIGHT_DURATIONS: readonly number[] = [
	6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1, 0
];

export const FRUIT_TABLE: readonly FruitSpec[] = [
	{ id: 'cherry', pts: 100, color: '#d94440' },
	{ id: 'strawberry', pts: 300, color: '#d94466' },
	{ id: 'orange', pts: 500, color: '#d9843b' },
	{ id: 'orange', pts: 500, color: '#d9843b' },
	{ id: 'apple', pts: 700, color: '#c93430' },
	{ id: 'apple', pts: 700, color: '#c93430' },
	{ id: 'melon', pts: 1000, color: '#2ea86a' },
	{ id: 'melon', pts: 1000, color: '#2ea86a' },
	{ id: 'galaxian', pts: 2000, color: '#d4a62a' },
	{ id: 'galaxian', pts: 2000, color: '#d4a62a' },
	{ id: 'bell', pts: 3000, color: '#d4a62a' },
	{ id: 'bell', pts: 3000, color: '#d4a62a' },
	{ id: 'key', pts: 5000, color: '#4596c7' }
];

const WAVE_L1: readonly WaveSegment[] = [
	{ mode: 'SCATTER', dur: 7 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 7 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 5 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 5 },
	{ mode: 'CHASE', dur: Number.POSITIVE_INFINITY }
];

const WAVE_L2_4: readonly WaveSegment[] = [
	{ mode: 'SCATTER', dur: 7 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 7 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 5 },
	{ mode: 'CHASE', dur: 1033 },
	{ mode: 'SCATTER', dur: 0.02 },
	{ mode: 'CHASE', dur: Number.POSITIVE_INFINITY }
];

const WAVE_L5_PLUS: readonly WaveSegment[] = [
	{ mode: 'SCATTER', dur: 5 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 5 },
	{ mode: 'CHASE', dur: 20 },
	{ mode: 'SCATTER', dur: 5 },
	{ mode: 'CHASE', dur: 1037 },
	{ mode: 'SCATTER', dur: 0.02 },
	{ mode: 'CHASE', dur: Number.POSITIVE_INFINITY }
];

const SPEEDS_L1: SpeedRatios = {
	pac: 0.8,
	pacFright: 0.9,
	ghost: 0.75,
	ghostFright: 0.5,
	tunnel: 0.4,
	elroy1: 0.8,
	elroy2: 0.85
};

const SPEEDS_L2_4: SpeedRatios = {
	pac: 0.9,
	pacFright: 0.95,
	ghost: 0.85,
	ghostFright: 0.55,
	tunnel: 0.45,
	elroy1: 0.9,
	elroy2: 0.95
};

const SPEEDS_L5_PLUS: SpeedRatios = {
	pac: 1.0,
	pacFright: 1.0,
	ghost: 0.95,
	ghostFright: 0.6,
	tunnel: 0.5,
	elroy1: 1.0,
	elroy2: 1.05
};

export function getFruitForLevel(lvl: number): FruitSpec {
	const index = Math.min(FRUIT_TABLE.length - 1, Math.max(0, lvl - 1));
	return FRUIT_TABLE[index];
}

export function getFrightDuration(lvl: number): number {
	const index = Math.min(FRIGHT_DURATIONS.length - 1, Math.max(0, lvl - 1));
	return FRIGHT_DURATIONS[index];
}

export function getWaveSchedule(lvl: number): readonly WaveSegment[] {
	if (lvl <= 1) return WAVE_L1;
	if (lvl <= 4) return WAVE_L2_4;
	return WAVE_L5_PLUS;
}

export function getSpeedRatios(lvl: number): SpeedRatios {
	if (lvl <= 1) return SPEEDS_L1;
	if (lvl <= 4) return SPEEDS_L2_4;
	return SPEEDS_L5_PLUS;
}

export function getElroyThresholds(lvl: number): { readonly e1: number; readonly e2: number } {
	if (lvl <= 1) return { e1: 20, e2: 10 };
	if (lvl === 2) return { e1: 30, e2: 15 };
	if (lvl <= 5) return { e1: 40, e2: 20 };
	return { e1: 50, e2: 25 };
}

export function evaluatePacmanMedal(score: number): PacmanMedal {
	if (score >= 25_000) return 'gold';
	if (score >= 10_000) return 'silver';
	if (score >= 2_500) return 'bronze';
	return 'none';
}

export function formatPacmanScore(score: number): string {
	return `${Math.max(0, Math.round(score)).toLocaleString('en-US')} pts`;
}

/**
 * Computes an exact upper bound for achievable score given level, dots, ghosts, and fruits.
 */
export function computeMaxScoreThroughLevel(
	level: number,
	dotsEaten: number,
	ghostsEaten: number,
	fruitsEaten: number
): number {
	const safeLevel = Math.max(1, Math.min(255, Math.floor(level)));
	const maxDots = safeLevel * PACMAN_TOTAL_PELLETS;
	const clampedDots = Math.max(0, Math.min(maxDots, Math.floor(dotsEaten)));
	const powerDots = Math.min(clampedDots, safeLevel * 4);
	const smallDots = clampedDots - powerDots;
	const dotScore = smallDots * 10 + powerDots * 50;

	const maxGhostsTotal = safeLevel * 16;
	const clampedGhosts = Math.max(0, Math.min(maxGhostsTotal, Math.floor(ghostsEaten)));
	const fullChains = Math.floor(clampedGhosts / 4);
	const remGhosts = clampedGhosts % 4;
	const remScore = remGhosts === 1 ? 1600 : remGhosts === 2 ? 2400 : remGhosts === 3 ? 2800 : 0;
	const ghostScore = fullChains * 3000 + remScore;

	let remainingFruits = Math.max(0, Math.min(safeLevel * 2, Math.floor(fruitsEaten)));
	let fruitScore = 0;
	for (let l = safeLevel; l >= 1 && remainingFruits > 0; l -= 1) {
		const take = Math.min(2, remainingFruits);
		fruitScore += take * getFruitForLevel(l).pts;
		remainingFruits -= take;
	}

	return Math.min(PACMAN_MAX_SCORE, dotScore + ghostScore + fruitScore);
}

/**
 * Computes conservative physical lower bound in ms for a completed Pac-Man run.
 */
export function computeMinPacmanRunMs(input: {
	readonly level: number;
	readonly dotsEaten: number;
	readonly ghostsEaten: number;
}): number {
	const level = Math.max(1, Math.floor(input.level));
	const dots = Math.max(0, Math.floor(input.dotsEaten));
	const ghosts = Math.max(0, Math.floor(input.ghostsEaten));
	return 4_500 + dots * 105 + (level - 1) * 2_000 + ghosts * 500;
}
