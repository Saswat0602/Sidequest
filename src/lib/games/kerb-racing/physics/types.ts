import type { SurfaceType } from '#lib/games/kerb-racing/track/types.js';

export interface VehicleControlInput {
	throttle: number;
	brake: number;
	steer: number;
	handbrake: boolean;
	shiftUpPressed?: boolean;
	shiftDownPressed?: boolean;
}

export interface VehicleState {
	x: number;
	y: number;
	z: number;
	yaw: number;
	vx: number;
	vz: number;
	yawRate: number;
	speed: number;
	forwardSpeed: number;
	lateralSpeed: number;
	slipAngle: number;
	steerAngle: number;
	pitch: number;
	roll: number;
	roadSlopePitch?: number;
	suspensionHeave: number;
	rpm: number;
	gear: number;
	wheelRotation: number;
	throttleApplied: number;
	brakeApplied: number;
	tyreSlip: number;
	tyreHeat: number;
	drsActive: boolean;
	shiftLight: boolean;
	surface: SurfaceType;
	onKerb: boolean;
	trackS: number;
	trackD: number;
	hitBarrier: boolean;
	distanceTraveled: number;
}
