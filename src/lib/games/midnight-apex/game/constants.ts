import type { HeatTierConfig } from '#lib/games/midnight-apex/game/types.js';

export const LANE_XS = [-7.2, -2.4, 2.4, 7.2] as const;
export const LANE_COUNT = 4;
export const ROAD_WIDTH = 20.5;
export const BARRIER_INNER_MARGIN = 0.35;
export const ROAD_HALF_LIMIT = ROAD_WIDTH * 0.5 - 1.45;

export function computeRoadHalfLimit(carHalfWidth: number): number {
	return ROAD_WIDTH * 0.5 - BARRIER_INNER_MARGIN - Math.max(0.85, Math.min(1.4, carHalfWidth));
}
export const SEG_LEN = 14;
export const SEG_COUNT = 26;
export const GANTRY_COUNT = 10;
export const BUILDING_COUNT = 36;
export const MAX_TRAFFIC_POOL = 16;
export const MAX_COP_POOL = 3;
export const MAX_ROADBLOCK_POOL = 3;
export const MAX_PICKUP_POOL = 10;
export const MAX_HAZARD_POOL = 10;
export const MAX_CALLOUTS_PER_FRAME = 6;
export const MAX_SPARKS_PER_FRAME = 8;

export const CURVE_OFFSET_FACTOR = 0.00072;
export const CURVE_YAW_FACTOR = 0.0014;
export const WORLD_SPEED_SCALE = 0.36;
export const MIN_DRIVE_SPEED = 115;
export const BRAKE_TARGET_SPEED = 120;
export const START_SPEED_KMH = 140;

export const HEAT_TIERS: readonly HeatTierConfig[] = [
	{
		stars: 1,
		scoreMult: 1.0,
		maxCops: 1,
		roadblocks: false,
		spikes: false,
		chopper: false,
		copSpeedBonus: 0,
		spawnIntervalSec: 8.5,
		unitLabel: 'Metro Patrol Cruiser'
	},
	{
		stars: 2,
		scoreMult: 1.3,
		maxCops: 1,
		roadblocks: false,
		spikes: false,
		chopper: false,
		copSpeedBonus: 20,
		spawnIntervalSec: 7.0,
		unitLabel: 'Patrol Interceptor'
	},
	{
		stars: 3,
		scoreMult: 1.7,
		maxCops: 2,
		roadblocks: true,
		spikes: true,
		chopper: false,
		copSpeedBonus: 40,
		spawnIntervalSec: 5.5,
		unitLabel: 'Patrol + SWAT Enforcer'
	},
	{
		stars: 4,
		scoreMult: 2.2,
		maxCops: 2,
		roadblocks: true,
		spikes: true,
		chopper: false,
		copSpeedBonus: 65,
		spawnIntervalSec: 4.6,
		unitLabel: 'SWAT + Black-Ops'
	},
	{
		stars: 5,
		scoreMult: 3.0,
		maxCops: 3,
		roadblocks: true,
		spikes: true,
		chopper: true,
		copSpeedBonus: 90,
		spawnIntervalSec: 3.8,
		unitLabel: 'Black-Ops + Chopper'
	}
];

export const TRAFFIC_PALETTE: readonly number[] = [
	0x38bdf8, 0xfb923c, 0xa855f7, 0x34d399, 0x94a3b8, 0xf472b6, 0xfacc15
];

export function computeCurveOffset(curve: number, z: number): number {
	if (z >= 0) return 0;
	return curve * z * z * CURVE_OFFSET_FACTOR;
}

export function computeCurveYaw(curve: number, z: number): number {
	return -curve * Math.min(0, z) * CURVE_YAW_FACTOR;
}
