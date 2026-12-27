import { BLOCKS_PER_METER, SPEED_TIERS } from '#lib/games/space-waves/game/constants.js';

export const SW_BOARD_CLASSIC = 'classic';
export const SW_BOARD_ENDLESS = 'endless';
export const SW_BOARD_RACE = 'race';

export const SW_VALID_BOARDS: readonly string[] = [
	SW_BOARD_CLASSIC,
	SW_BOARD_ENDLESS,
	SW_BOARD_RACE
];

export const SW_MAX_ENDLESS_METERS = 25000;
export const SW_MAX_CLASSIC_PCT = 100;
export const SW_MAX_DIAMONDS = 5_000_000;
export const SW_MIN_CLASSIC_RUN_MS = 1200;
export const SW_MAX_METERS_PER_SEC = (SPEED_TIERS[4.0] / BLOCKS_PER_METER) * 1.15;

export const SW_VALID_WORLD_IDS: readonly string[] = ['world1', 'world2', 'world3', 'special'];

/** Computes minimum physically plausible run time (ms) for an Endless meter submission. */
export function computeMinEndlessRunMs(meters: number): number {
	if (meters <= 0) return 1000;
	return Math.max(1000, Math.floor((meters / SW_MAX_METERS_PER_SEC) * 1000 * 0.85));
}

/** Computes minimum physically plausible run time (ms) for a Classic % submission. */
export function computeMinClassicRunMs(pct: number): number {
	if (pct <= 0) return 800;
	return Math.max(800, Math.floor((pct / 100) * 14000 * 0.75));
}
