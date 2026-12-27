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

function writeCooldownControl(
	slot: AiRacerSlot,
	trackIndex: TrackSpatialIndex,
	raceElapsedTime: number,
	out: VehicleControlInput
): void {
	const v = slot.vehicle;
	const finishElapsed =
		slot.entry.finishTime !== null ? raceElapsedTime - slot.entry.finishTime : 0;
	out.handbrake = false;
	out.shiftUpPressed = false;
	out.shiftDownPressed = false;

	if (finishElapsed >= 3.5 || v.speed < 0.25) {
		out.throttle = 0;
		out.brake = v.speed > 0.25 ? 0.65 : 0;
		out.steer = 0;
		return;
	}

	// Pull gently toward the right shoulder and cruise down to cool-down pace.
	const shoulderD = Math.max(0, trackIndex.definition.roadHalfWidth - 1.6);
	const lookS = (v.trackS + 14 / trackIndex.totalLength) % 1;
	trackIndex.spline.sampleInto(lookS, slot.runtime.splineScratch);
	const tx = slot.runtime.splineScratch.position.x + slot.runtime.splineScratch.right.x * shoulderD;
	const tz = slot.runtime.splineScratch.position.z + slot.runtime.splineScratch.right.z * shoulderD;
	const desiredYaw = Math.atan2(-(tx - v.x), -(tz - v.z));
	let yawError = v.yaw - desiredYaw;
	while (yawError > Math.PI) yawError -= Math.PI * 2;
	while (yawError < -Math.PI) yawError += Math.PI * 2;

	out.steer = Math.max(-0.5, Math.min(0.5, yawError * 1.4));
	const targetSpeed = finishElapsed < 1.8 ? 10 : 0;
	if (v.forwardSpeed > targetSpeed + 0.8) {
		out.throttle = 0;
		out.brake = Math.min(0.65, (v.forwardSpeed - targetSpeed) / 14);
	} else {
		out.throttle = targetSpeed > 0 ? 0.2 : 0;
		out.brake = 0;
	}
}

/** Advances all AI opponents on the grid by one fixed physics timestep. */
export function stepAiRacerSlots(ctx: AiStepContext): void {
	for (let i = 0; i < ctx.aiSlots.length; i += 1) {
		const slot = ctx.aiSlots[i];
		const v = slot.vehicle;
		const prevS = v.trackS;

		if (slot.entry.finished) {
			writeCooldownControl(slot, ctx.trackIndex, ctx.raceElapsedTime, ctx.aiInputScratch);
			stepVehicle(
				v,
				ctx.aiInputScratch,
				ctx.trackIndex,
				ctx.dt,
				ctx.scratchProjection,
				slot.tuning,
				0
			);
			advanceUnwrappedProgress(slot.entry, prevS, v.trackS);
			continue;
		}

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
			slot.completedLaps += 1;
			if (slot.entry.bestLapTime === null || aiTiming.completedLapTime < slot.entry.bestLapTime) {
				slot.entry.bestLapTime = aiTiming.completedLapTime;
			}
			if (!slot.entry.finished && slot.completedLaps >= ctx.targetLaps) {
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
