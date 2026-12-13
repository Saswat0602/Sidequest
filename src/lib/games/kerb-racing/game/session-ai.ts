import { stepAiControl } from '#lib/games/kerb-racing/ai/driver.js';
import type { RacingLineProfile } from '#lib/games/kerb-racing/ai/racing-line.js';
import {
	type AiRacerSlot,
	EMPTY_STEP_EVENTS,
	evaluateLaunchBand,
	type LaunchRating,
	type SessionStepEvents
} from '#lib/games/kerb-racing/game/session-types.js';
import { advanceUnwrappedProgress } from '#lib/games/kerb-racing/game/standings.js';
import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { VehicleControlInput, VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import { stepVehicle } from '#lib/games/kerb-racing/physics/vehicle.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import type { TrackProjection } from '#lib/games/kerb-racing/track/types.js';
import type { InputFrame } from '#lib/platform/input/types.js';

export interface AiStepContext {
	readonly aiSlots: readonly AiRacerSlot[];
	readonly vehicles: readonly VehicleState[];
	readonly racingLine: RacingLineProfile;
	readonly trackIndex: TrackSpatialIndex;
	readonly targetLaps: number;
	readonly raceElapsedTime: number;
	readonly dt: number;
	readonly aiInputScratch: VehicleControlInput;
	readonly scratchProjection: TrackProjection;
	readonly slipstreamBuf: Float64Array;
}

/** Advances all AI opponents on the grid by one fixed physics timestep. */
export function stepAiRacerSlots(ctx: AiStepContext): void {
	for (let i = 0; i < ctx.aiSlots.length; i += 1) {
		const slot = ctx.aiSlots[i];
		const v = slot.vehicle;
		const prevS = v.trackS;

		stepAiControl(
			slot.runtime,
			v,
			ctx.vehicles,
			ctx.racingLine,
			ctx.trackIndex,
			ctx.dt,
			ctx.aiInputScratch
		);
		stepVehicle(
			v,
			ctx.aiInputScratch,
			ctx.trackIndex,
			ctx.dt,
			ctx.scratchProjection,
			slot.tuning,
			ctx.slipstreamBuf[i + 1]
		);

		advanceUnwrappedProgress(slot.entry, prevS, v.trackS);
		const aiTiming = slot.timer.step(ctx.dt, prevS, v.trackS);
		slot.entry.lap = Math.min(slot.timer.getSnapshot(v.trackS).lap, ctx.targetLaps);
		if (aiTiming.completedLapTime !== null) {
			if (slot.entry.bestLapTime === null || aiTiming.completedLapTime < slot.entry.bestLapTime) {
				slot.entry.bestLapTime = aiTiming.completedLapTime;
			}
			if (!slot.entry.finished && slot.entry.unwrappedProgress >= ctx.targetLaps - 0.15) {
				slot.entry.finished = true;
				slot.entry.finishTime = ctx.raceElapsedTime;
			}
		}
	}
}

export interface CountdownStepState {
	countdownActive: boolean;
	lightsLit: number;
	lightTimer: number;
	lightsOutBannerTimer: number;
	launchRpmNormalized: number;
}

export function stepRaceLaunchCountdown(
	state: CountdownStepState,
	vehicle: VehicleState,
	dt: number,
	input: InputFrame,
	lightStepSec: number,
	lightsHoldSec: number
): SessionStepEvents {
	const targetNorm = input.throttle > 0.1 ? 0.98 : 0.15;
	const rate = input.throttle > 0.1 ? 2.8 : 3.6;
	const factor = Math.max(0, Math.min(1, rate * dt));
	state.launchRpmNormalized += (targetNorm - state.launchRpmNormalized) * factor;

	const idle = VEHICLE_CONSTANTS.idleRpm;
	vehicle.rpm = idle + state.launchRpmNormalized * (VEHICLE_CONSTANTS.maxRpm - idle);
	vehicle.throttleApplied = input.throttle;

	let countdownTick = false;
	let lightsOut = false;
	let launchRating: LaunchRating | null = null;

	state.lightTimer -= dt;
	if (state.lightTimer <= 0) {
		if (state.lightsLit < 5) {
			state.lightsLit += 1;
			countdownTick = true;
			state.lightTimer = state.lightsLit < 5 ? lightStepSec : lightsHoldSec;
		} else {
			state.countdownActive = false;
			state.lightsOutBannerTimer = 0.65;
			lightsOut = true;
			const launch = evaluateLaunchBand(state.launchRpmNormalized);
			launchRating = launch.rating;
			if (launch.launchSpeed > 0) {
				vehicle.vx = -Math.sin(vehicle.yaw) * launch.launchSpeed;
				vehicle.vz = -Math.cos(vehicle.yaw) * launch.launchSpeed;
				vehicle.speed = launch.launchSpeed;
				vehicle.forwardSpeed = launch.launchSpeed;
			}
		}
	}

	return { ...EMPTY_STEP_EVENTS, countdownTick, lightsOut, launchRating };
}
