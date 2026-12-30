import { FIXED_DT } from '#lib/platform/loop.js';
import type { SurfaceType } from '#lib/games/torque-trials/game/types.js';

export const TORQUE_FIXED_DT = FIXED_DT;
export const TORQUE_PHYSICS_SUBSTEPS = 4;
export const TORQUE_SUB_DT = FIXED_DT / TORQUE_PHYSICS_SUBSTEPS;
export const TORQUE_DEFAULT_GRAVITY = 980;
export const TORQUE_BOTTOM_OUT_RATIO = 0.96;
export const TORQUE_ROOF_UPSIDE_DOWN_RAD = (115 * Math.PI) / 180;
export const TORQUE_ROOF_TIMEOUT_SEC = 0.65;
export const TORQUE_FLIP_AIRTIME_MIN_SEC = 0.25;
export const TORQUE_FLIP_RAD_THRESHOLD = (320 * Math.PI) / 180;
export const TORQUE_CLEAN_LAND_TOLERANCE_RAD = (35 * Math.PI) / 180;
export const TORQUE_GHOST_SAMPLE_STRIDE = 3; // 20 Hz from 60 Hz loop
export const TORQUE_GHOST_MAX_SAMPLES = 900; // 45s cap * 20 Hz
export const TORQUE_PARTICLE_POOL_CAP = 128;
export const TORQUE_POPUP_POOL_CAP = 16;
export const TORQUE_WORLD_H = 600;
export const TORQUE_MIN_RUN_MS = 3_000;
export const TORQUE_MAX_ENDLESS_METERS = 5_000;

export interface SurfacePhysicsSpec {
	readonly friction: number;
	readonly rollingDrag: number;
	readonly boostImpulse: number;
}

export const SURFACE_PHYSICS: Readonly<Record<SurfaceType, SurfacePhysicsSpec>> = {
	road: { friction: 1.0, rollingDrag: 0.42, boostImpulse: 0 },
	wood: { friction: 0.94, rollingDrag: 0.48, boostImpulse: 0 },
	steel: { friction: 0.96, rollingDrag: 0.36, boostImpulse: 0 },
	mud: { friction: 0.64, rollingDrag: 1.85, boostImpulse: 0 },
	ice: { friction: 0.44, rollingDrag: 0.12, boostImpulse: 0 },
	boost: { friction: 1.15, rollingDrag: 0.25, boostImpulse: 340 }
};
