export const BASE_SLAB_SIZE = 3.0;
export const SLAB_THICKNESS = 0.52;
export const BASE_PEDESTAL_HEIGHT = 4.5;
export const SWING_BOUND = 4.2;

export const PERFECT_EPSILON = 0.11;
export const REGROW_STREAK = 3;
export const REGROW_AMOUNT = 0.14;
export const FEVER_STREAK = 8;
export const DANGER_WIDTH_RATIO = 0.25;

export const BASE_GLIDE_SPEED = 3.3;
export const SPEED_STEP_PER_LEVEL = 0.085;
export const MAX_GLIDE_SPEED = 7.4;

export const RUSH_DURATION_SEC = 60;
export const MAX_DEBRIS = 24;
export const DEBRIS_GRAVITY = 18.0;
export const DEBRIS_FADE_RATE = 0.85;

export const NORMAL_DROP_POINTS = 10;
export const PERFECT_BASE_POINTS = 25;
export const PERFECT_COMBO_MULT_CAP = 8;

/** Minimum plausible average ms/floor for server anti-cheat sanity checks. */
export const MIN_MS_PER_FLOOR = 220;

export function maxPossibleScoreForHeight(height: number): number {
	const safeH = Math.max(0, Math.floor(height));
	let total = 0;
	for (let i = 1; i <= safeH; i += 1) {
		total += PERFECT_BASE_POINTS * Math.min(i, PERFECT_COMBO_MULT_CAP);
	}
	return total;
}
