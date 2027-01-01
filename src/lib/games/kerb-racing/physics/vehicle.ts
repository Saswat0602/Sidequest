import {
	DEFAULT_VEHICLE_TUNING,
	type VehicleTuning
} from '#lib/games/kerb-racing/physics/catalog.js';
import { GRAVITY, VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { VehicleControlInput, VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import type { TransmissionMode } from '#lib/games/kerb-racing/progression/types.js';
import {
	createEmptyTrackProjection,
	type TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import type { TrackDefinition, TrackProjection } from '#lib/games/kerb-racing/track/types.js';

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function isInsideDrsZone(def: TrackDefinition, s: number): boolean {
	const zones = def.drsZones;
	if (!zones || zones.length === 0) return false;
	for (let i = 0; i < zones.length; i += 1) {
		const z = zones[i];
		if (z.startS <= z.endS ? s >= z.startS && s <= z.endS : s >= z.startS || s <= z.endS) {
			return true;
		}
	}
	return false;
}

/** Computes active speed-sensitive steering lock (radians). */
export function computeMaxSteer(forwardSpeed: number): number {
	const speedBlend = clamp(Math.abs(forwardSpeed) / VEHICLE_CONSTANTS.steerSpeedTransition, 0, 1);
	return (
		VEHICLE_CONSTANTS.maxSteerLowSpeed +
		(VEHICLE_CONSTANTS.maxSteerHighSpeed - VEHICLE_CONSTANTS.maxSteerLowSpeed) * speedBlend
	);
}

/** Normalizes engine RPM into [0, 1] using shared VEHICLE_CONSTANTS bounds. */
export function normalizeRpm(rpm: number): number {
	const span = VEHICLE_CONSTANTS.maxRpm - VEHICLE_CONSTANTS.idleRpm;
	return clamp((rpm - VEHICLE_CONSTANTS.idleRpm) / Math.max(1, span), 0, 1);
}

function computeReverseRpm(forwardSpeed: number): number {
	const ratio = clamp(
		Math.abs(forwardSpeed) / Math.max(1, VEHICLE_CONSTANTS.maxReverseSpeed),
		0,
		1
	);
	return VEHICLE_CONSTANTS.idleRpm + ratio * (VEHICLE_CONSTANTS.maxRpm - VEHICLE_CONSTANTS.idleRpm);
}

function computeAutoGearAndRpm(
	forwardSpeed: number,
	tops: readonly number[]
): { gear: number; rpm: number } {
	if (forwardSpeed < -0.5) {
		return { gear: -1, rpm: computeReverseRpm(forwardSpeed) };
	}
	const absSpeed = Math.max(0, forwardSpeed);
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

function computeManualRpm(forwardSpeed: number, gear: number, tops: readonly number[]): number {
	if (gear < 0) return computeReverseRpm(forwardSpeed);
	const idx = clamp(gear - 1, 0, tops.length - 1);
	const prevTop = idx === 0 ? 0 : tops[idx - 1] * 0.52;
	const currTop = tops[idx];
	const ratio = clamp((Math.max(0, forwardSpeed) - prevTop) / Math.max(1, currTop - prevTop), 0, 1);
	return VEHICLE_CONSTANTS.idleRpm + ratio * (VEHICLE_CONSTANTS.maxRpm - VEHICLE_CONSTANTS.idleRpm);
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
		roadSlopePitch: Math.asin(clamp(projection.tangent.y, -0.5, 0.5)),
		suspensionHeave: 0,
		rpm: VEHICLE_CONSTANTS.idleRpm,
		gear: 1,
		wheelRotation: 0,
		throttleApplied: 0,
		brakeApplied: 0,
		tyreSlip: 0,
		tyreHeat: 0.15,
		drsActive: false,
		shiftLight: false,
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
	slipstreamBoost: number,
	drsActive: boolean,
	limiterCut: number
): number {
	const tops = tuning.car.gearTopSpeeds;
	const topRef = tops[tops.length - 1] ?? 66;
	let driveBrakeAccel: number;
	if (vLong > 0.35 || (vLong >= -0.35 && throttle >= brake)) {
		const torqueFade = 1 - 0.16 * clamp(Math.abs(vLong) / Math.max(1, topRef), 0, 1);
		const draftBoost = vLong > 8 && slipstreamBoost > 0 ? 1 + 0.11 * slipstreamBoost : 1;
		const drsBoost = drsActive ? 1.09 * (tuning.drsBoostScale ?? 1) : 1.0;
		const driveAccel =
			throttle * tuning.car.engineAccel * torqueFade * draftBoost * drsBoost * limiterCut;
		const brakeDecel = vLong > 0.1 ? brake * tuning.car.brakeDecel * (0.72 + 0.28 * grip) : 0;
		driveBrakeAccel = driveAccel - brakeDecel;
	} else {
		const reverseDrive =
			vLong > -VEHICLE_CONSTANTS.maxReverseSpeed ? -brake * VEHICLE_CONSTANTS.reverseAccel : 0;
		const reverseBrake = throttle * tuning.car.brakeDecel;
		driveBrakeAccel = reverseDrive + reverseBrake;
	}

	const aeroScale = 1 / Math.max(0.5, tuning.car.topSpeedScale * tuning.car.topSpeedScale);
	const draftAeroFactor = vLong > 8 && slipstreamBoost > 0 ? 1 - 0.38 * slipstreamBoost : 1;
	const drsAeroFactor = drsActive ? 0.68 : 1.0;
	const aero =
		-VEHICLE_CONSTANTS.aeroDrag *
		aeroScale *
		draftAeroFactor *
		drsAeroFactor *
		vLong *
		Math.abs(vLong);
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
	dt: number,
	tuning: VehicleTuning,
	transmission: TransmissionMode,
	drsActive: boolean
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
	state.drsActive = drsActive;
	state.surface = projectionScratch.surface;
	state.onKerb =
		projectionScratch.surface === 'kerb_flat' || projectionScratch.surface === 'kerb_rumble';
	state.trackS = projectionScratch.s;
	state.trackD = projectionScratch.d;

	const rawSlip = clamp(
		Math.abs(state.slipAngle) * 1.45 + (brake > 0.7 && speed > 12 ? 0.35 : 0),
		0,
		1
	);
	state.tyreSlip = rawSlip;
	const targetHeat = clamp(0.15 + rawSlip * 0.85, 0.15, 1);
	const heatRate = targetHeat > state.tyreHeat ? 0.42 : 0.14 * (tuning.tyreCoolingScale ?? 1);
	state.tyreHeat = clamp(state.tyreHeat + (targetHeat - state.tyreHeat) * heatRate * dt, 0.15, 1);

	// Positive rotation.x lifts the -Z nose on throttle (squat) and dives on braking.
	const targetPitch = clamp(aLong * 0.0022, -0.045, 0.045);
	const lateralG = state.forwardSpeed * state.yawRate;
	// Positive rotation.z dips the -X left side, leaning toward the outside of right turns (yawRate < 0).
	const targetRoll = clamp(-lateralG * 0.0028, -0.065, 0.065);
	const suspAlpha = clamp(14 * dt, 0, 1);
	state.pitch += (targetPitch - state.pitch) * suspAlpha;
	// Positive tangent.y (climbing uphill) lifts the -Z car nose upward (+rotation.x).
	const targetSlope = Math.asin(clamp(projectionScratch.tangent.y, -0.5, 0.5));
	state.roadSlopePitch =
		(state.roadSlopePitch ?? targetSlope) +
		(targetSlope - (state.roadSlopePitch ?? targetSlope)) * suspAlpha;

	const bumpAmp = projectionScratch.properties.bumpAmplitude;
	const rumbleWave =
		bumpAmp > 0 && speed > 1.5
			? Math.sin(state.distanceTraveled * VEHICLE_CONSTANTS.kerbRumbleFrequency) * bumpAmp
			: 0;
	state.roll += (targetRoll + rumbleWave * 0.35 - state.roll) * suspAlpha;
	state.suspensionHeave += (rumbleWave - state.suspensionHeave) * clamp(20 * dt, 0, 1);

	const tops = tuning.car.gearTopSpeeds;
	if (transmission === 'manual') {
		if (state.forwardSpeed < -0.5) {
			state.gear = -1;
		} else if (state.gear < 0 && state.forwardSpeed >= 0.25) {
			state.gear = 1;
		} else if (state.gear !== -1) {
			state.gear = clamp(state.gear, 1, tops.length);
		}
		state.rpm = computeManualRpm(state.forwardSpeed, state.gear, tops);
	} else {
		const { gear, rpm } = computeAutoGearAndRpm(state.forwardSpeed, tops);
		state.gear = gear;
		state.rpm = rpm;
	}
	state.shiftLight = state.gear > 0 && normalizeRpm(state.rpm) >= 0.86;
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
	slipstreamBoost = 0,
	transmission: TransmissionMode = 'auto'
): void {
	const throttle = clamp(input.throttle, 0, 1);
	const brake = clamp(input.brake, 0, 1);
	const steer = clamp(input.steer, -1, 1);
	const tops = tuning.car.gearTopSpeeds;

	const fx = -Math.sin(state.yaw);
	const fz = -Math.cos(state.yaw);
	const rx = Math.cos(state.yaw);
	const rz = -Math.sin(state.yaw);

	let vLong = state.vx * fx + state.vz * fz;
	let vLat = state.vx * rx + state.vz * rz;

	if (transmission === 'manual') {
		if (input.shiftUpPressed) {
			state.gear = state.gear < 0 ? 1 : Math.min(tops.length, state.gear + 1);
		} else if (input.shiftDownPressed) {
			if (state.gear > 1) state.gear -= 1;
			else if (state.gear === 1 && vLong < -0.1) state.gear = -1;
		} else if (state.gear !== -1) {
			state.gear = clamp(state.gear, 1, tops.length);
		}
	}

	track.projectPointInto(state.x, state.z, projectionScratch, state.trackS);
	const surfaceProps = projectionScratch.properties;
	const drsActive =
		vLong > 18 && throttle > 0.7 && isInsideDrsZone(track.definition, projectionScratch.s);
	const gearTop = state.gear > 0 ? (tops[clamp(state.gear - 1, 0, tops.length - 1)] ?? 66) : 66;
	const limiterCut =
		transmission === 'manual' &&
		state.gear > 0 &&
		state.gear < tops.length &&
		vLong > gearTop * 1.03
			? 0.2
			: 1.0;

	const speedBlend = clamp(Math.abs(vLong) / VEHICLE_CONSTANTS.steerSpeedTransition, 0, 1);
	const maxSteer = computeMaxSteer(vLong);
	let steerAngle = steer * maxSteer;

	// Right turn yields yawRate < 0 and vLat < 0 (currentSlip < 0); oppose slide without fighting active turn-in.
	const currentSlip = Math.abs(vLong) > 4 ? Math.atan2(vLat, Math.abs(vLong)) : 0;
	if (tuning.handling.counterSteerAssist > 0 && Math.abs(currentSlip) > 0.08 && vLong > 4) {
		const fightingTurn = steer !== 0 && Math.sign(steer) === -Math.sign(currentSlip);
		const assistScale = fightingTurn ? 0.65 : 1.0;
		steerAngle = clamp(
			steerAngle +
				clamp(currentSlip * tuning.handling.counterSteerAssist * assistScale, -0.25, 0.25),
			-maxSteer,
			maxSteer
		);
	}

	const aLong = computeLongitudinalAccel(
		vLong,
		throttle,
		brake,
		surfaceProps.grip,
		surfaceProps.drag,
		projectionScratch.tangent.y,
		tuning,
		slipstreamBoost,
		drsActive,
		limiterCut
	);
	vLong += aLong * dt;
	if (Math.abs(vLong) < 0.08 && throttle === 0 && brake === 0) {
		vLong = 0;
	}

	const aeroBonus = 1 + tuning.car.aeroDownforce * speedBlend * speedBlend;
	const heatGripPenalty = state.tyreHeat > 0.78 ? 1 - (state.tyreHeat - 0.78) * 0.62 : 1.0;
	const combinedGrip =
		surfaceProps.grip *
		tuning.car.gripScale *
		tuning.handling.gripMultiplier *
		aeroBonus *
		heatGripPenalty;

	const weightShift = clamp((aLong / GRAVITY) * tuning.car.weightTransferRate, -0.28, 0.28);
	const turnGripFactor = clamp(combinedGrip * (1 - weightShift * 0.35), 0.35, 1.35);
	const absVLong = Math.abs(vLong);
	// Cap yaw rate within available lateral tyre grip so assist stabilizes instead of snapping sideways.
	const yawGripBudget =
		VEHICLE_CONSTANTS.maxLateralAccel *
		combinedGrip *
		(1 + tuning.handling.escAssist * 0.28) *
		(1.06 - tuning.handling.escAssist * 0.2);
	const maxYawForGrip = Math.min(
		VEHICLE_CONSTANTS.maxYawRate,
		yawGripBudget / Math.max(absVLong, 0.5)
	);
	const desiredYawRate =
		absVLong > 0.25
			? clamp(
					((-steerAngle * vLong) / tuning.car.wheelbase) * turnGripFactor,
					-maxYawForGrip,
					maxYawForGrip
				)
			: 0;

	const yawResponse = VEHICLE_CONSTANTS.yawResponseRate * (1 + tuning.handling.escAssist * 0.25);
	state.yawRate += (desiredYawRate - state.yawRate) * clamp(yawResponse * dt, 0, 1);
	state.yaw += state.yawRate * dt;

	const nextFx = -Math.sin(state.yaw);
	const nextFz = -Math.cos(state.yaw);
	const nextRx = Math.cos(state.yaw);
	const nextRz = -Math.sin(state.yaw);

	// Re-project velocity into the rotated body frame so cornering builds genuine lateral slip.
	const preVx = fx * vLong + rx * vLat;
	const preVz = fz * vLong + rz * vLat;
	vLong = preVx * nextFx + preVz * nextFz;
	vLat = preVx * nextRx + preVz * nextRz;

	const brakeTailFactor = 1 - brake * (1 - tuning.car.brakeBias) * 0.2;
	const throttleOversteer = 1 - throttle * 0.14 * Math.max(0, tuning.car.driftBias - 0.9);
	const latGrip =
		combinedGrip *
		throttleOversteer *
		brakeTailFactor *
		(1 + tuning.handling.escAssist * 0.28) *
		(input.handbrake ? VEHICLE_CONSTANTS.handbrakeGripScale : 1.0);
	const latAccel = clamp(
		-vLat * tuning.car.cornerStiffness * latGrip,
		-VEHICLE_CONSTANTS.maxLateralAccel * latGrip,
		VEHICLE_CONSTANTS.maxLateralAccel * latGrip
	);
	vLat += latAccel * dt;
	if (Math.abs(vLat) < 0.05 && Math.abs(steer) < 0.05) {
		vLat = 0;
	}

	state.vx = nextFx * vLong + nextRx * vLat;
	state.vz = nextFz * vLong + nextRz * vLat;
	state.x += state.vx * dt;
	state.z += state.vz * dt;

	track.projectPointInto(state.x, state.z, projectionScratch, state.trackS);
	resolveBarrierCollision(state, track, projectionScratch);
	updateTelemetryAndSuspension(
		state,
		projectionScratch,
		aLong,
		steerAngle,
		throttle,
		brake,
		dt,
		tuning,
		transmission,
		drsActive
	);
}
