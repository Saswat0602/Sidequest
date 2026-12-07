import { LapTimer, type SectorNumber } from '#lib/game/timing.js';
import type { InputFrame } from '#lib/input/types.js';
import type { VehicleState } from '#lib/physics/types.js';
import { createVehicleState, resetVehicleToCenterline, stepVehicle } from '#lib/physics/vehicle.js';
import { createEmptyTrackProjection, TrackSpatialIndex } from '#lib/track/surface.js';
import type { SurfaceType, TrackDefinition, TrackProjection } from '#lib/track/types.js';

export interface TelemetrySnapshot {
	speedKmh: number;
	speedMps: number;
	gear: number;
	rpmNormalized: number;
	throttle: number;
	slipAngle: number;
	surface: SurfaceType;
	onKerb: boolean;
	hitBarrier: boolean;
	lap: number;
	currentLapTime: number;
	bestLapTime: number | null;
	lastLapTime: number | null;
	liveDelta: number | null;
	currentSector: SectorNumber;
	trackS: number;
	playerX: number;
	playerZ: number;
	paused: boolean;
}

export interface SessionStepEvents {
	completedLapTime: number | null;
	completedSector: SectorNumber | null;
	completedSectorTime: number | null;
	isNewBestLap: boolean;
	hitBarrierEdge: boolean;
}

const EMPTY_STEP_EVENTS: SessionStepEvents = {
	completedLapTime: null,
	completedSector: null,
	completedSectorTime: null,
	isNewBestLap: false,
	hitBarrierEdge: false
};

/**
 * Pure simulation session managing vehicle dynamics, checkpoint lap timing,
 * and pause/restart state without Three.js or DOM dependencies.
 */
export class FreeDriveSession {
	readonly definition: TrackDefinition;
	readonly trackIndex: TrackSpatialIndex;
	readonly vehicle: VehicleState;
	readonly timing: LapTimer;
	paused = false;

	private readonly scratchProjection: TrackProjection;
	private prevHitBarrier = false;

	constructor(definition: TrackDefinition) {
		this.definition = definition;
		this.trackIndex = new TrackSpatialIndex(definition);
		this.vehicle = createVehicleState(this.trackIndex, 0, 0);
		this.timing = new LapTimer();
		this.scratchProjection = createEmptyTrackProjection();
	}

	step(dt: number, input: InputFrame): SessionStepEvents {
		if (this.paused) {
			return EMPTY_STEP_EVENTS;
		}

		const prevS = this.vehicle.trackS;
		if (input.resetPressed) {
			resetVehicleToCenterline(this.vehicle, this.trackIndex);
			this.prevHitBarrier = false;
			return EMPTY_STEP_EVENTS;
		}

		stepVehicle(this.vehicle, input, this.trackIndex, dt, this.scratchProjection);
		const timingEvents = this.timing.step(dt, prevS, this.vehicle.trackS);
		const hitBarrierEdge = this.vehicle.hitBarrier && !this.prevHitBarrier;
		this.prevHitBarrier = this.vehicle.hitBarrier;

		return {
			completedLapTime: timingEvents.completedLapTime,
			completedSector: timingEvents.completedSector,
			completedSectorTime: timingEvents.completedSectorTime,
			isNewBestLap: timingEvents.isNewBestLap,
			hitBarrierEdge
		};
	}

	restart(preserveBest = true): void {
		const fresh = createVehicleState(this.trackIndex, 0, 0);
		Object.assign(this.vehicle, fresh);
		this.timing.reset(preserveBest);
		this.prevHitBarrier = false;
		this.paused = false;
	}

	setPaused(paused: boolean): void {
		this.paused = paused;
	}

	togglePause(): boolean {
		this.paused = !this.paused;
		return this.paused;
	}

	readTelemetry(out: TelemetrySnapshot): TelemetrySnapshot {
		const timingSnap = this.timing.getSnapshot(this.vehicle.trackS);
		out.speedKmh = Math.round(this.vehicle.speed * 3.6);
		out.speedMps = this.vehicle.speed;
		out.gear = this.vehicle.gear;
		out.rpmNormalized = Math.max(0, Math.min(1, (this.vehicle.rpm - 2200) / (8800 - 2200)));
		out.throttle = this.vehicle.throttleApplied;
		out.slipAngle = this.vehicle.slipAngle;
		out.surface = this.vehicle.surface;
		out.onKerb = this.vehicle.onKerb;
		out.hitBarrier = this.vehicle.hitBarrier;
		out.lap = timingSnap.lap;
		out.currentLapTime = timingSnap.currentLapTime;
		out.bestLapTime = timingSnap.bestLapTime;
		out.lastLapTime = timingSnap.lastLapTime;
		out.liveDelta = timingSnap.liveDelta;
		out.currentSector = timingSnap.currentSector;
		out.trackS = this.vehicle.trackS;
		out.playerX = this.vehicle.x;
		out.playerZ = this.vehicle.z;
		out.paused = this.paused;
		return out;
	}
}
