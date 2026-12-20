import type { ActiveLapState } from '#lib/games/kerb-racing/game/timing.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

export interface GhostSample {
	time: number;
	s: number;
	x: number;
	y: number;
	z: number;
	yaw: number;
	steerAngle: number;
	wheelRotation: number;
}

function wrapAngleDiff(target: number, current: number): number {
	const diff = target - current;
	return Math.atan2(Math.sin(diff), Math.cos(diff));
}

function copyVehicleStateInto(src: VehicleState, dst: VehicleState): void {
	dst.x = src.x;
	dst.y = src.y;
	dst.z = src.z;
	dst.yaw = src.yaw;
	dst.vx = src.vx;
	dst.vz = src.vz;
	dst.yawRate = src.yawRate;
	dst.speed = src.speed;
	dst.forwardSpeed = src.forwardSpeed;
	dst.lateralSpeed = src.lateralSpeed;
	dst.slipAngle = src.slipAngle;
	dst.steerAngle = src.steerAngle;
	dst.pitch = src.pitch;
	dst.roll = src.roll;
	dst.suspensionHeave = src.suspensionHeave;
	dst.rpm = src.rpm;
	dst.gear = src.gear;
	dst.wheelRotation = src.wheelRotation;
	dst.throttleApplied = src.throttleApplied;
	dst.brakeApplied = src.brakeApplied;
	dst.surface = src.surface;
	dst.onKerb = src.onKerb;
	dst.trackS = src.trackS;
	dst.trackD = src.trackD;
	dst.hitBarrier = src.hitBarrier;
	dst.distanceTraveled = src.distanceTraveled;
	dst.tyreSlip = src.tyreSlip;
	dst.tyreHeat = src.tyreHeat;
	dst.drsActive = src.drsActive;
	dst.shiftLight = src.shiftLight;
}

function createZeroVehicleSnapshot(): VehicleState {
	return {
		x: 0,
		y: 0,
		z: 0,
		yaw: 0,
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
		rpm: 2200,
		gear: 1,
		wheelRotation: 0,
		throttleApplied: 0,
		brakeApplied: 0,
		surface: 'asphalt',
		onKerb: false,
		trackS: 0,
		trackD: 0,
		hitBarrier: false,
		distanceTraveled: 0,
		tyreSlip: 0,
		tyreHeat: 0.15,
		drsActive: false,
		shiftLight: false
	};
}

/**
 * Samples interpolated ghost car pose at elapsedLapTime into outState without allocations.
 */
export function sampleGhostAtTime(
	samples: readonly GhostSample[],
	elapsedLapTime: number,
	outState: VehicleState
): boolean {
	const count = samples.length;
	if (count === 0) return false;
	if (count === 1 || elapsedLapTime <= samples[0].time) {
		const p = samples[0];
		outState.x = p.x;
		outState.y = p.y;
		outState.z = p.z;
		outState.yaw = p.yaw;
		outState.steerAngle = p.steerAngle;
		outState.wheelRotation = p.wheelRotation;
		return true;
	}

	const last = samples[count - 1];
	if (elapsedLapTime >= last.time) {
		outState.x = last.x;
		outState.y = last.y;
		outState.z = last.z;
		outState.yaw = last.yaw;
		outState.steerAngle = last.steerAngle;
		outState.wheelRotation = last.wheelRotation;
		return true;
	}

	let low = 0;
	let high = count - 1;
	while (low + 1 < high) {
		const mid = (low + high) >> 1;
		if (samples[mid].time <= elapsedLapTime) {
			low = mid;
		} else {
			high = mid;
		}
	}

	const a = samples[low];
	const b = samples[high];
	const span = b.time - a.time;
	const t = span > 1e-6 ? (elapsedLapTime - a.time) / span : 0;

	outState.x = a.x + (b.x - a.x) * t;
	outState.y = a.y + (b.y - a.y) * t;
	outState.z = a.z + (b.z - a.z) * t;
	outState.yaw = a.yaw + wrapAngleDiff(b.yaw, a.yaw) * t;
	outState.steerAngle = a.steerAngle + (b.steerAngle - a.steerAngle) * t;
	outState.wheelRotation = a.wheelRotation + (b.wheelRotation - a.wheelRotation) * t;
	return true;
}

const GHOST_SAMPLE_INTERVAL = 1 / 15;

/**
 * Records current-lap poses at ~15 Hz and stores personal-best Time Trial lap
 * trajectories for translucent ghost car playback.
 */
export class LapGhostRecorder {
	private currentSamples: GhostSample[] = [];
	private bestSamples: GhostSample[] = [];
	private sampleTimer = 0;

	record(elapsedLapTime: number, state: VehicleState, dt: number): void {
		this.sampleTimer += dt;
		if (this.currentSamples.length > 0 && this.sampleTimer < GHOST_SAMPLE_INTERVAL) {
			return;
		}
		this.sampleTimer = 0;
		this.currentSamples.push({
			time: elapsedLapTime,
			s: state.trackS,
			x: state.x,
			y: state.y,
			z: state.z,
			yaw: state.yaw,
			steerAngle: state.steerAngle,
			wheelRotation: state.wheelRotation
		});
	}

	truncateAfterTime(elapsedLapTime: number): void {
		while (
			this.currentSamples.length > 0 &&
			this.currentSamples[this.currentSamples.length - 1].time > elapsedLapTime
		) {
			this.currentSamples.pop();
		}
		this.sampleTimer = GHOST_SAMPLE_INTERVAL;
	}

	promoteCurrentLapToBest(): void {
		if (this.currentSamples.length === 0) return;
		this.bestSamples = this.currentSamples;
		this.currentSamples = [];
		this.sampleTimer = 0;
	}

	resetCurrentLap(): void {
		this.currentSamples = [];
		this.sampleTimer = 0;
	}

	resetAll(): void {
		this.currentSamples = [];
		this.bestSamples = [];
		this.sampleTimer = 0;
	}

	hasBestGhost(): boolean {
		return this.bestSamples.length > 1;
	}

	getBestSampleCount(): number {
		return this.bestSamples.length;
	}

	exportBestSamples(): GhostSample[] {
		return this.bestSamples.map((s) => ({ ...s }));
	}

	loadBestSamples(samples: readonly GhostSample[]): void {
		this.bestSamples = samples.map((s) => ({ ...s }));
	}

	sampleBestInto(elapsedLapTime: number, outState: VehicleState): boolean {
		return sampleGhostAtTime(this.bestSamples, elapsedLapTime, outState);
	}
}

interface RewindSlot {
	readonly vehicle: VehicleState;
	readonly lapState: ActiveLapState;
	unwrappedProgress: number;
}

export const REWIND_CAPACITY = 90;
const REWIND_CAPTURE_INTERVAL = 1 / 30;

/**
 * Fixed-capacity 3-second rewind ring buffer (~30 Hz snapshots) using pre-allocated slots
 * for zero-allocation capture and rewind playback in Time Trial.
 */
export class RewindRingBuffer {
	private readonly slots: RewindSlot[];
	private head = 0;
	private count = 0;
	private captureTimer = 0;

	constructor(capacity = REWIND_CAPACITY) {
		this.slots = [];
		for (let i = 0; i < capacity; i += 1) {
			this.slots.push({
				vehicle: createZeroVehicleSnapshot(),
				lapState: {
					lap: 1,
					currentLapTime: 0,
					highestSector: 0,
					sector1Time: null,
					sector2Time: null
				},
				unwrappedProgress: 0
			});
		}
	}

	capture(
		vehicle: VehicleState,
		lapState: ActiveLapState,
		unwrappedProgress: number,
		dt: number
	): void {
		this.captureTimer += dt;
		if (this.count > 0 && this.captureTimer < REWIND_CAPTURE_INTERVAL) {
			return;
		}
		this.captureTimer = 0;

		const cap = this.slots.length;
		const writeIdx = (this.head + this.count) % cap;
		if (this.count < cap) {
			this.count += 1;
		} else {
			this.head = (this.head + 1) % cap;
		}

		const slot = this.slots[writeIdx];
		copyVehicleStateInto(vehicle, slot.vehicle);
		slot.lapState.lap = lapState.lap;
		slot.lapState.currentLapTime = lapState.currentLapTime;
		slot.lapState.highestSector = lapState.highestSector;
		slot.lapState.sector1Time = lapState.sector1Time;
		slot.lapState.sector2Time = lapState.sector2Time;
		slot.unwrappedProgress = unwrappedProgress;
	}

	popInto(
		outVehicle: VehicleState,
		outLapState: ActiveLapState
	): { popped: boolean; unwrappedProgress: number } {
		if (this.count === 0) {
			return { popped: false, unwrappedProgress: 0 };
		}

		const cap = this.slots.length;
		const latestIdx = (this.head + this.count - 1) % cap;
		this.count -= 1;

		const slot = this.slots[latestIdx];
		copyVehicleStateInto(slot.vehicle, outVehicle);
		outLapState.lap = slot.lapState.lap;
		outLapState.currentLapTime = slot.lapState.currentLapTime;
		outLapState.highestSector = slot.lapState.highestSector;
		outLapState.sector1Time = slot.lapState.sector1Time;
		outLapState.sector2Time = slot.lapState.sector2Time;
		return { popped: true, unwrappedProgress: slot.unwrappedProgress };
	}

	getCount(): number {
		return this.count;
	}

	getFillRatio(): number {
		return this.count / this.slots.length;
	}

	clear(): void {
		this.head = 0;
		this.count = 0;
		this.captureTimer = 0;
	}
}
