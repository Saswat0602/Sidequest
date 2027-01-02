import { FIXED_DT } from '#lib/platform/loop.js';
import type {
	SurfaceType,
	TorqueCoinKind,
	TorquePowerupKind
} from '#lib/games/torque-trials/game/types.js';

export const TORQUE_PIXELS_PER_METER = 24;
export const TORQUE_FIXED_DT = FIXED_DT;
export const TORQUE_PHYSICS_SUBSTEPS = 4;
export const TORQUE_SUB_DT = FIXED_DT / TORQUE_PHYSICS_SUBSTEPS;
export const TORQUE_DEFAULT_GRAVITY = 980;
export const TORQUE_BOTTOM_OUT_RATIO = 0.96;
export const TORQUE_ROOF_UPSIDE_DOWN_RAD = (115 * Math.PI) / 180;
export const TORQUE_ROOF_TIMEOUT_SEC = 0.65;
export const TORQUE_FLIP_AIRTIME_MIN_SEC = 0.25;
export const TORQUE_FLIP_RAD_THRESHOLD = (320 * Math.PI) / 180;
export const TORQUE_CLEAN_LAND_TOLERANCE_RAD = (38 * Math.PI) / 180;
export const TORQUE_GHOST_SAMPLE_STRIDE = 3; // 20 Hz from 60 Hz loop
export const TORQUE_GHOST_MAX_SAMPLES = 1_800; // 90s cap * 20 Hz for long stages
export const TORQUE_PARTICLE_POOL_CAP = 160;
export const TORQUE_POPUP_POOL_CAP = 20;
export const TORQUE_WORLD_H = 600;
export const TORQUE_MIN_RUN_MS = 3_000;
export const TORQUE_MAX_ENDLESS_METERS = 10_000;
export const TORQUE_SPEED_CAP_PX = 1_320;

export const TORQUE_LOW_FUEL_RATIO = 0.25;
export const TORQUE_OUT_OF_FUEL_STOP_SEC = 5.0;
export const TORQUE_OUT_OF_FUEL_SPEED_PX = 12;
export const TORQUE_WINGS_GRAVITY_MULT = 0.62;
export const TORQUE_DEFAULT_FUEL_DRAIN_PER_SEC = 5.4;
export const TORQUE_IDLE_FUEL_DRAIN_RATIO = 0.28;
export const TORQUE_FUEL_CAN_REFILL = 100;
export const TORQUE_FUEL_CAN_INTERVAL_METERS = 115;
export const TORQUE_MAGNET_RADIUS_PX = 270;
export const TORQUE_ECO_FUEL_BONUS = 25;
export const TORQUE_TURBO_SPEED_MULT = 1.38;
export const TORQUE_TURBO_TORQUE_MULT = 1.48;

export const TORQUE_POWERUP_DURATIONS: Readonly<Record<TorquePowerupKind, number>> = {
	turbo: 4.5,
	magnet: 8.0,
	shield: 10.0,
	eco_fuel: 8.0
};

export const TORQUE_COIN_VALUES: Readonly<Record<TorqueCoinKind, number>> = {
	coin_5: 5,
	coin_25: 25,
	coin_100: 100,
	coin_500: 500
};

export interface SurfacePhysicsSpec {
	readonly friction: number;
	readonly rollingDrag: number;
	readonly boostImpulse: number;
}

export const SURFACE_PHYSICS: Readonly<Record<SurfaceType, SurfacePhysicsSpec>> = {
	road: { friction: 1.04, rollingDrag: 0.42, boostImpulse: 0 },
	wood: { friction: 0.98, rollingDrag: 0.48, boostImpulse: 0 },
	steel: { friction: 1.02, rollingDrag: 0.36, boostImpulse: 0 },
	mud: { friction: 0.72, rollingDrag: 1.35, boostImpulse: 0 },
	ice: { friction: 0.48, rollingDrag: 0.14, boostImpulse: 0 },
	boost: { friction: 1.22, rollingDrag: 0.22, boostImpulse: 440 }
};
