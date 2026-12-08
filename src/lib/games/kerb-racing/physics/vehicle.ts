import {
	DEFAULT_VEHICLE_TUNING,
	type VehicleTuning
} from '#lib/games/kerb-racing/physics/catalog.js';
import { GRAVITY, VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { VehicleControlInput, VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import {
	createEmptyTrackProjection,
	type TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import type { TrackProjection } from '#lib/games/kerb-racing/track/types.js';

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function computeGearAndRpm(forwardSpeed: number): { gear: number; rpm: number } {
	const absSpeed = Math.max(0, forwardSpeed);
	const tops = VEHICLE_CONSTANTS.gearTopSpeeds;
	let gearIndex = 0;
	while (gearIndex < tops.length - 1 && absSpeed > tops[gearIndex] * 0.93) {
		gearIndex += 1;
	}
	const prevTop = gearIndex === 0 ? 0 : tops[gearIndex - 1] * 0.58;
	const currTop = tops[gearIndex];
	const ratio = clamp((absSpeed - prevTop) / Math.max(1, currTop - prevTop), 0, 1);
	const rpm =
		VEHICLE_CONSTANTS.idleRpm + ratio * (VEHICLE_CONSTANTS.maxRpm - VEHICLE_CONSTANTS.idleRpm);
	return { gear: gearIndex + 1, rpm };
}

/** Spawns a deterministic VehicleState aligned to the track at progress s and lateral offset d. */
export function createVehicleState(
	track: TrackSpatialIndex,
	s = 0,
	lateralOffset = 0
): VehicleState {
	const sample = track.spline.sampleAt(s);
	const projection = createEmptyTrackProjection();
	const x = sample.position.x + sample.right.x * lateralOffset;
	const z = sample.position.z + sample.right.z * lateralOffset;
	track.projectPointInto(x, z, projection, s);

	return {
		x,
		y: projection.elevation,
		z,
		yaw: Math.atan2(-sample.tangent.x, -sample.tangent.z),
		vx: 0,
		vz: 0,
		yawRate: 0,
		speed: 0,
		forwardSpeed: 0,
		lateralSpeed: 0,
		slipAngle: 0,
		steerAngle: 0,
		pitch: 0,
		roll: 0,
		suspensionHeave: 0,
		rpm: VEHICLE_CONSTANTS.idleRpm,
		gear: 1,
		wheelRotation: 0,
		throttleApplied: 0,
		brakeApplied: 0,
		surface: projection.surface,
		onKerb: projection.surface === 'kerb_flat' || projection.surface === 'kerb_rumble',
		trackS: projection.s,
		trackD: projection.d,
		hitBarrier: false,
		distanceTraveled: 0
	};
}

/** Resets a vehicle onto the nearest centerline point facing forward along the track. */
export function resetVehicleToCenterline(state: VehicleState, track: TrackSpatialIndex): void {
	const reset = createVehicleState(track, state.trackS, 0);
	Object.assign(state, reset);
}

function computeLongitudinalAccel(
	vLong: number,
	throttle: number,
	brake: number,
	grip: number,
	drag: number,
	slopeY: number,
	tuning: VehicleTuning,
	slipstreamBoost: number
): number {
	const topRef = 64 * tuning.car.topSpeedScale;
	let driveBrakeAccel: number;
	if (vLong > 0.35 || (vLong >= -0.35 && throttle >= brake)) {
		const torqueFade = 1 - 0.16 * clamp(Math.abs(vLong) / topRef, 0, 1);
		const draftBoost = vLong > 8 && slipstreamBoost > 0 ? 1 + 0.11 * slipstreamBoost : 1;
		const driveAccel =
			throttle * VEHICLE_CONSTANTS.engineAccel * tuning.car.accelScale * torqueFade * draftBoost;
		const brakeDecel =
			vLong > 0.1
				? brake * VEHICLE_CONSTANTS.brakeDecel * tuning.car.brakeScale * (0.72 + 0.28 * grip)
				: 0;
		driveBrakeAccel = driveAccel - brakeDecel;
	} else {
		const reverseDrive =
			vLong > -VEHICLE_CONSTANTS.maxReverseSpeed ? -brake * VEHICLE_CONSTANTS.reverseAccel : 0;
		const reverseBrake = throttle * VEHICLE_CONSTANTS.brakeDecel * tuning.car.brakeScale;
		driveBrakeAccel = reverseDrive + reverseBrake;
	}

	const aeroScale = 1 / (tuning.car.topSpeedScale * tuning.car.topSpeedScale);
	const draftAeroFactor = vLong > 8 && slipstreamBoost > 0 ? 1 - 0.38 * slipstreamBoost : 1;
	const aero = -VEHICLE_CONSTANTS.aeroDrag * aeroScale * draftAeroFactor * vLong * Math.abs(vLong);
	const rolling = -VEHICLE_CONSTANTS.rollingDrag * drag * vLong;
	const slope = -GRAVITY * slopeY;
	return driveBrakeAccel + aero + rolling + slope;
}

export function resolveBarrierCollision(
	state: VehicleState,
	track: TrackSpatialIndex,
	projectionScratch: TrackProjection
): void {
	const maxOffset = track.barrierHalfWidth - VEHICLE_CONSTANTS.carHalfWidth;
	state.hitBarrier = false;
	if (Math.abs(projectionScratch.d) <= maxOffset) return;

	const sideSign = projectionScratch.d > 0 ? 1 : -1;
	const correction = sideSign * maxOffset - projectionScratch.d;
	state.x += projectionScratch.right.x * correction;
	state.z += projectionScratch.right.z * correction;

	const nx = projectionScratch.right.x * sideSign;
	const nz = projectionScratch.right.z * sideSign;
	const vOut = state.vx * nx + state.vz * nz;
	if (vOut > 0) {
		const tx = -nz;
		const tz = nx;
		const vTan = (state.vx * tx + state.vz * tz) * VEHICLE_CONSTANTS.barrierTangentialRetention;
		const vReflected = -vOut * VEHICLE_CONSTANTS.barrierRestitution;
		state.vx = tx * vTan + nx * vReflected;
		state.vz = tz * vTan + nz * vReflected;
		state.yawRate *= 0.4;
	}
	state.hitBarrier = true;
	track.projectPointInto(state.x, state.z, projectionScratch, state.trackS);
}

function updateTelemetryAndSuspension(
	state: VehicleState,
	projectionScratch: TrackProjection,
	aLong: number,
	steerAngle: number,
	throttle: number,
	brake: number,
	dt: number
): void {
	const fx = -Math.sin(state.yaw);
	const fz = -Math.cos(state.yaw);
	const rx = Math.cos(state.yaw);
	const rz = -Math.sin(state.yaw);

	const speed = Math.hypot(state.vx, state.vz);
	state.y = projectionScratch.elevation;
	state.speed = speed;
	state.forwardSpeed = state.vx * fx + state.vz * fz;
	state.lateralSpeed = state.vx * rx + state.vz * rz;
	state.slipAngle = speed > 1.0 ? Math.atan2(state.lateralSpeed, Math.abs(state.forwardSpeed)) : 0;
	state.steerAngle = steerAngle;
	state.distanceTraveled += speed * dt;
	state.wheelRotation += (state.forwardSpeed * dt) / VEHICLE_CONSTANTS.wheelRadius;
	state.throttleApplied = throttle;
	state.brakeApplied = brake;
	state.surface = projectionScratch.surface;
	state.onKerb =
		projectionScratch.surface === 'kerb_flat' || projectionScratch.surface === 'kerb_rumble';
	state.trackS = projectionScratch.s;
	state.trackD = projectionScratch.d;

	const targetPitch = clamp(-aLong * 0.0022, -0.045, 0.045);
	const lateralG = state.forwardSpeed * state.yawRate;
	const targetRoll = clamp(lateralG * 0.0028, -0.065, 0.065);
	const suspAlpha = clamp(14 * dt, 0, 1);
	state.pitch += (targetPitch - state.pitch) * suspAlpha;

	const bumpAmp = projectionScratch.properties.bumpAmplitude;
	const rumbleWave =
		bumpAmp > 0 && speed > 1.5
			? Math.sin(state.distanceTraveled * VEHICLE_CONSTANTS.kerbRumbleFrequency) * bumpAmp
			: 0;
	state.roll += (targetRoll + rumbleWave * 0.35 - state.roll) * suspAlpha;
	state.suspensionHeave += (rumbleWave - state.suspensionHeave) * clamp(20 * dt, 0, 1);

	const { gear, rpm } = computeGearAndRpm(state.forwardSpeed);
	state.gear = gear;
	state.rpm = rpm;
}

/**
 * Advances vehicle dynamics by a single fixed timestep dt (seconds).
 * Mutates state and projectionScratch in place to avoid 60 Hz heap allocations.
 */
export function stepVehicle(
	state: VehicleState,
	input: VehicleControlInput,
	track: TrackSpatialIndex,
	dt: number,
	projectionScratch: TrackProjection,
	tuning: VehicleTuning = DEFAULT_VEHICLE_TUNING,
	slipstreamBoost = 0
): void {
	const throttle = clamp(input.throttle, 0, 1);
	const brake = clamp(input.brake, 0, 1);
	const steer = clamp(input.steer, -1, 1);

	const fx = -Math.sin(state.yaw);
	const fz = -Math.cos(state.yaw);
	const rx = Math.cos(state.yaw);
	const rz = -Math.sin(state.yaw);

	let vLong = state.vx * fx + state.vz * fz;
	let vLat = state.vx * rx + state.vz * rz;

	track.projectPointInto(state.x, state.z, projectionScratch, state.trackS);
	const surfaceProps = projectionScratch.properties;

	const speedBlend = clamp(Math.abs(vLong) / VEHICLE_CONSTANTS.steerSpeedTransition, 0, 1);
	const maxSteer =
		VEHICLE_CONSTANTS.maxSteerLowSpeed +
		(VEHICLE_CONSTANTS.maxSteerHighSpeed - VEHICLE_CONSTANTS.maxSteerLowSpeed) * speedBlend;
	let steerAngle = steer * maxSteer;

	const currentSlip = Math.abs(vLong) > 4 ? Math.atan2(vLat, Math.abs(vLong)) : 0;
	if (tuning.handling.counterSteerAssist > 0 && Math.abs(currentSlip) > 0.1 && vLong > 4) {
		steerAngle += clamp(-currentSlip * tuning.handling.counterSteerAssist, -0.25, 0.25);
	}

	const aLong = computeLongitudinalAccel(
		vLong,
		throttle,
		brake,
		surfaceProps.grip,
		surfaceProps.drag,
		projectionScratch.tangent.y,
		tuning,
		slipstreamBoost
	);
	vLong += aLong * dt;
	if (Math.abs(vLong) < 0.08 && throttle === 0 && brake === 0) {
		vLong = 0;
	}

	const aeroBonus = 1 + tuning.car.aeroDownforce * speedBlend * speedBlend;
	const combinedGrip =
		surfaceProps.grip * tuning.car.gripScale * tuning.handling.gripMultiplier * aeroBonus;

	const weightShift = clamp((aLong / GRAVITY) * 0.22, -0.25, 0.25);
	const turnGripFactor = clamp(combinedGrip * (1 - weightShift * 0.35), 0.35, 1.35);
	const desiredYawRate =
		Math.abs(vLong) > 0.25
			? clamp(
					((-steerAngle * vLong) / VEHICLE_CONSTANTS.wheelbase) * turnGripFactor,
					-VEHICLE_CONSTANTS.maxYawRate,
					VEHICLE_CONSTANTS.maxYawRate
				)
			: 0;

	const yawResponse = VEHICLE_CONSTANTS.yawResponseRate * (1 + tuning.handling.escAssist * 0.25);
	state.yawRate += (desiredYawRate - state.yawRate) * clamp(yawResponse * dt, 0, 1);
	state.yaw += state.yawRate * dt;

	const throttleOversteer = 1 - throttle * 0.14 * Math.max(0, tuning.car.driftBias - 0.9);
	const latGrip =
		combinedGrip *
		throttleOversteer *
		(1 + tuning.handling.escAssist * 0.28) *
		(input.handbrake ? VEHICLE_CONSTANTS.handbrakeGripScale : 1.0);
	const latAccel = clamp(
		-vLat * VEHICLE_CONSTANTS.cornerStiffness * latGrip,
		-VEHICLE_CONSTANTS.maxLateralAccel * latGrip,
		VEHICLE_CONSTANTS.maxLateralAccel * latGrip
	);
	vLat += latAccel * dt;
	if (Math.abs(vLat) < 0.05 && Math.abs(steer) < 0.05) {
		vLat = 0;
	}

	const nextFx = -Math.sin(state.yaw);
	const nextFz = -Math.cos(state.yaw);
	const nextRx = Math.cos(state.yaw);
	const nextRz = -Math.sin(state.yaw);

	state.vx = nextFx * vLong + nextRx * vLat;
	state.vz = nextFz * vLong + nextRz * vLat;
	state.x += state.vx * dt;
	state.z += state.vz * dt;

	track.projectPointInto(state.x, state.z, projectionScratch, state.trackS);
	resolveBarrierCollision(state, track, projectionScratch);
	updateTelemetryAndSuspension(state, projectionScratch, aLong, steerAngle, throttle, brake, dt);
}
