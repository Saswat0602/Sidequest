export const SIM_HZ = 240;
export const FIXED_DT = 1 / SIM_HZ;
/** Clamped to Side Quest Rule 02 (12 sub-ticks max at 240 Hz) to prevent stalls and tunneling. */
export const MAX_FRAME_DT = 0.05;

export const VIEWPORT_HEIGHT_BLOCKS = 12.0;
export const WORLD_FLOOR_Y = 0.5;
export const WORLD_CEILING_Y = 11.5;
export const PLAYER_SCREEN_X_RATIO = 0.25;
export const MAX_LOOKAHEAD_BLOCKS = 22.0;

export const SPEED_TIERS = {
	0.5: 8.372,
	1.0: 10.386,
	2.0: 12.914,
	3.0: 15.6,
	4.0: 19.2
} as const;

export const WAVE_SLOPE = {
	normal: 1.0,
	mini: 2.0
} as const;

/** Dual-hitbox radii in world blocks — never modified by equipped cosmetic skins. */
export const FATAL_CORE_RADIUS = 0.14;
export const SLIDE_HALO_RADIUS = 0.22;
export const CORNER_BEVEL_TOLERANCE = 0.06;
export const BLOCKS_PER_METER = 3.5;

/** Forgiving hazard shrink ratios. */
export const SPIKE_WIDTH_RATIO = 0.45;
export const SPIKE_HEIGHT_RATIO = 0.55;
export const SPIKE_BASE_OFFSET_RATIO = 0.1;
export const SAW_HIT_RADIUS_RATIO = 0.75;

export const PRACTICE_DEFAULT_FLAGS = 5;
export const CRASH_FREEZE_SEC = 0.2;
export const RESUME_COUNTDOWN_SEC = 0.8;

export const SQRT2_INV = Math.SQRT1_2;
