import {
	createEmptyRacingLineSample,
	type RacingLineProfile,
	type RacingLineSample
} from '#lib/games/kerb-racing/ai/racing-line.js';
import type { CarId } from '#lib/games/kerb-racing/physics/catalog.js';
import type { VehicleControlInput, VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import { resetVehicleToCenterline } from '#lib/games/kerb-racing/physics/vehicle.js';
import type { AiDifficultyId } from '#lib/games/kerb-racing/progression/types.js';
import { createEmptySplineSample, type SplineSample } from '#lib/games/kerb-racing/track/spline.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';

export const AI_DIFFICULTY_SCALE: Readonly<Record<AiDifficultyId, number>> = {
	rookie: 0.8,
	club: 0.9,
	pro: 0.99,
	ace: 1.07
};

export interface AiDriverSpec {
	readonly id: string;
	readonly name: string;
	readonly carId: CarId;
	readonly liveryHex: string;
	readonly paceSkill: number;
	readonly aggression: number;
}

export const AI_ROSTER: readonly AiDriverSpec[] = [
	{
		id: 'ai-lindqvist',
		name: 'K. Lindqvist',
		carId: 'v10',
		liveryHex: '#255387',
		paceSkill: 0.96,
		aggression: 0.85
	},
	{
		id: 'ai-verdi',
		name: 'M. Verdi',
		carId: 'gt3',
		liveryHex: '#1f6e4a',
		paceSkill: 0.94,
		aggression: 0.78
	},
	{
		id: 'ai-takahashi',
		name: 'R. Takahashi',
		carId: 'drift',
		liveryHex: '#a95826',
		paceSkill: 0.92,
		aggression: 0.88
	},
	{
		id: 'ai-moreau',
		name: 'A. Moreau',
		carId: 'gt3',
		liveryHex: '#e6e6e0',
		paceSkill: 0.9,
		aggression: 0.68
	},
	{
		id: 'ai-kowalski',
		name: 'S. Kowalski',
		carId: 'drift',
		liveryHex: '#3f4b75',
		paceSkill: 0.88,
		aggression: 0.72
	},
	{
		id: 'ai-sato',
		name: 'H. Sato',
		carId: 'gt3',
		liveryHex: '#575753',
		paceSkill: 0.86,
		aggression: 0.65
	},
	{
		id: 'ai-novak',
		name: 'L. Novak',
		carId: 'v10',
		liveryHex: '#8a6d3b',
		paceSkill: 0.84,
		aggression: 0.6
	},
	{
		id: 'ai-chen',
		name: 'M. Chen',
		carId: 'gt3',
		liveryHex: '#136f75',
		paceSkill: 0.91,
		aggression: 0.74
	},
	{
		id: 'ai-rossi',
		name: 'D. Rossi',
		carId: 'v10',
		liveryHex: '#7c3f4c',
		paceSkill: 0.95,
		aggression: 0.82
	},
	{
		id: 'ai-berg',
		name: 'E. Berg',
		carId: 'drift',
		liveryHex: '#4a5d4e',
		paceSkill: 0.87,
		aggression: 0.7
	},
	{
		id: 'ai-silva',
		name: 'T. Silva',
		carId: 'gt3',
		liveryHex: '#6b5b73',
		paceSkill: 0.89,
		aggression: 0.69
	}
];

export interface AiDriverRuntime {
	readonly spec: AiDriverSpec;
	readonly difficultyScale: number;
	readonly lanePreference: number;
	overtakeOffset: number;
	stuckTimer: number;
	recoveryTimer: number;
	readonly lineScratch: RacingLineSample;
	readonly probeScratch: RacingLineSample;
	readonly splineScratch: SplineSample;
}

export function createAiDriverRuntime(
	spec: AiDriverSpec,
	index: number,
	difficulty: AiDifficultyId = 'club'
): AiDriverRuntime {
	const laneSign = index % 2 === 0 ? 1 : -1;
	const lanePreference = laneSign * (0.25 + (index % 3) * 0.22);
	return {
		spec,
		difficultyScale: AI_DIFFICULTY_SCALE[difficulty],
		lanePreference,
		overtakeOffset: 0,
		stuckTimer: 0,
		recoveryTimer: 0,
		lineScratch: createEmptyRacingLineSample(),
		probeScratch: createEmptyRacingLineSample(),
		splineScratch: createEmptySplineSample()
	};
}

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function wrapS(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

function wrapAngle(angle: number): number {
	let a = angle;
	while (a > Math.PI) a -= Math.PI * 2;
	while (a < -Math.PI) a += Math.PI * 2;
	return a;
}

const avoidOut = { offset: 0, blockedFactor: 1 };

function computeAvoidanceAndSpacing(
	runtime: AiDriverRuntime,
	vehicle: VehicleState,
	allVehicles: readonly VehicleState[],
	trackIndex: TrackSpatialIndex
): void {
	const totalLen = trackIndex.totalLength;
	const safeRoadHalf = Math.max(1.5, trackIndex.definition.roadHalfWidth - 1.4);
	const aggression = runtime.spec.aggression;
	const maxLook = 18 + aggression * 10;
	const passMargin = 2.35 + (1 - aggression) * 0.55;
	let closestAhead = maxLook;
	let desiredOffset = 0;
	let blockedFactor = 1;

	for (let i = 0; i < allVehicles.length; i += 1) {
		const other = allVehicles[i];
		if (other === vehicle) continue;

		let aheadMeters = wrapS(other.trackS - vehicle.trackS) * totalLen;
		if (aheadMeters > totalLen * 0.5) aheadMeters -= totalLen;
		if (aheadMeters < -2.6 || aheadMeters >= maxLook) continue;

		const latGap = other.trackD - vehicle.trackD;
		const absLat = Math.abs(latGap);
		// Side-by-side radar: nudge away gently instead of merging into overlapped rival
		if (aheadMeters <= 0.6 && absLat < passMargin + 0.35) {
			desiredOffset = latGap >= 0 ? -passMargin : passMargin;
			continue;
		}
		if (aheadMeters > 0.6 && aheadMeters < closestAhead && absLat < passMargin + 0.15) {
			closestAhead = aheadMeters;
			const passRightD = other.trackD + passMargin;
			const passLeftD = other.trackD - passMargin;
			const rightClear = passRightD <= safeRoadHalf;
			const leftClear = passLeftD >= -safeRoadHalf;

			if (latGap >= 0 && leftClear) {
				desiredOffset = -passMargin;
			} else if (latGap < 0 && rightClear) {
				desiredOffset = passMargin;
			} else if (rightClear) {
				desiredOffset = passMargin;
			} else {
				desiredOffset = other.trackD > 0 ? -passMargin : passMargin;
				// If boxed in very closely ahead, modulate speed to avoid ramming
				const cautionDist = 7.5 + (1 - aggression) * 4.5;
				if (aheadMeters < cautionDist) {
					blockedFactor = Math.min(blockedFactor, clamp(aheadMeters / cautionDist, 0.55, 1));
				}
			}
		}
	}

	avoidOut.offset = desiredOffset;
	avoidOut.blockedFactor = blockedFactor;
}

/**
 * Computes deterministic steering, throttle, and braking inputs for an AI vehicle.
 * Zero heap allocations per call.
 */
export function stepAiControl(
	runtime: AiDriverRuntime,
	vehicle: VehicleState,
	allVehicles: readonly VehicleState[],
	profile: RacingLineProfile,
	trackIndex: TrackSpatialIndex,
	dt: number,
	out: VehicleControlInput
): VehicleControlInput {
	out.handbrake = false;

	if (vehicle.speed < 1.8) {
		runtime.stuckTimer += dt;
		if (runtime.stuckTimer > 4.2) {
			resetVehicleToCenterline(vehicle, trackIndex);
			runtime.stuckTimer = 0;
			runtime.recoveryTimer = 0;
		} else if (runtime.stuckTimer > 1.8 && runtime.recoveryTimer <= 0) {
			runtime.recoveryTimer = 0.8;
		}
	} else {
		runtime.stuckTimer = Math.max(0, runtime.stuckTimer - dt * 1.5);
	}

	if (runtime.recoveryTimer > 0) {
		runtime.recoveryTimer = Math.max(0, runtime.recoveryTimer - dt);
		out.throttle = 0;
		out.brake = 0.85;
		out.steer = vehicle.trackD > 0 ? 0.7 : -0.7;
		return out;
	}

	computeAvoidanceAndSpacing(runtime, vehicle, allVehicles, trackIndex);
	runtime.overtakeOffset += (avoidOut.offset - runtime.overtakeOffset) * clamp(dt * 4.5, 0, 1);

	const totalLen = trackIndex.totalLength;
	const lookaheadMeters = clamp(6.5 + vehicle.speed * 0.34, 6.5, 22.0);
	const lookS = wrapS(vehicle.trackS + lookaheadMeters / totalLen);

	profile.sampleInto(lookS, runtime.lineScratch);
	const safeOffsetCap = Math.max(1.2, trackIndex.definition.roadHalfWidth - 1.25);
	const targetD = clamp(
		runtime.lineScratch.targetD + runtime.lanePreference * 0.35 + runtime.overtakeOffset,
		-safeOffsetCap,
		safeOffsetCap
	);

	trackIndex.spline.sampleInto(lookS, runtime.splineScratch);
	const tx = runtime.splineScratch.position.x + runtime.splineScratch.right.x * targetD;
	const tz = runtime.splineScratch.position.z + runtime.splineScratch.right.z * targetD;

	const desiredYaw = Math.atan2(-(tx - vehicle.x), -(tz - vehicle.z));
	const yawError = wrapAngle(vehicle.yaw - desiredYaw);
	out.steer = clamp(yawError * 2.2, -1, 1);

	// Inspect upcoming speed profile probes so braking initiates ahead of sharp bends
	let targetSpeed = runtime.lineScratch.targetSpeed;
	for (let step = 1; step <= 2; step += 1) {
		const probeS = wrapS(vehicle.trackS + (lookaheadMeters + step * 14) / totalLen);
		profile.sampleInto(probeS, runtime.probeScratch);
		if (runtime.probeScratch.targetSpeed < targetSpeed) {
			targetSpeed = runtime.probeScratch.targetSpeed;
		}
	}

	targetSpeed *=
		runtime.spec.paceSkill *
		(runtime.difficultyScale / AI_DIFFICULTY_SCALE.pro) *
		avoidOut.blockedFactor;
	if (Math.abs(yawError) > 0.42) {
		targetSpeed *= 0.84;
	}

	const speedExcess = vehicle.forwardSpeed - targetSpeed;
	if (speedExcess > 1.2) {
		out.throttle = 0;
		out.brake = clamp((speedExcess - 1.2) / 7.0, 0.08, 1);
	} else if (speedExcess > 0.15) {
		out.throttle = clamp(1 - (speedExcess - 0.15) / 1.05, 0.25, 0.85);
		out.brake = 0;
	} else {
		out.throttle = clamp(1 - Math.abs(out.steer) * 0.22, 0.72, 1);
		out.brake = 0;
	}

	return out;
}
