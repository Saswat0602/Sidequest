import { LapTimer, type SectorNumber } from '#lib/games/kerb-racing/game/timing.js';
import type { InputFrame } from '#lib/platform/input/types.js';
import {
	DEFAULT_VEHICLE_TUNING,
	type VehicleTuning
} from '#lib/games/kerb-racing/physics/catalog.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import {
	createVehicleState,
	resetVehicleToCenterline,
	stepVehicle
} from '#lib/games/kerb-racing/physics/vehicle.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import type {
	SurfaceType,
	TrackDefinition,
	TrackProjection
} from '#lib/games/kerb-racing/track/types.js';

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
	targetLaps: number;
	currentLapTime: number;
	bestLapTime: number | null;
	lastLapTime: number | null;
	liveDelta: number | null;
	currentSector: SectorNumber;
	trackS: number;
	playerX: number;
	playerZ: number;
	paused: boolean;
	completedLapsCount: number;
}

export interface SessionStepEvents {
	completedLapTime: number | null;
	completedSector: SectorNumber | null;
	completedSectorTime: number | null;
	isNewBestLap: boolean;
	hitBarrierEdge: boolean;
	sessionCompleted: boolean;
}

const EMPTY_STEP_EVENTS: SessionStepEvents = {
	completedLapTime: null,
	completedSector: null,
	completedSectorTime: null,
	isNewBestLap: false,
	hitBarrierEdge: false,
	sessionCompleted: false
};

/**
 * Pure simulation session managing vehicle dynamics, checkpoint lap timing,
 * tuning, and pause/restart state without Three.js or DOM dependencies.
 */
export class FreeDriveSession {
	readonly definition: TrackDefinition;
	readonly trackIndex: TrackSpatialIndex;
	readonly vehicle: VehicleState;
	readonly timing: LapTimer;
	paused = false;
	sessionComplete = false;
	lapTimes: number[] = [];

	private tuning: VehicleTuning;
	private readonly scratchProjection: TrackProjection;
	private prevHitBarrier = false;

	constructor(definition: TrackDefinition, tuning: VehicleTuning = DEFAULT_VEHICLE_TUNING) {
		this.definition = definition;
		this.tuning = tuning;
		this.trackIndex = new TrackSpatialIndex(definition);
		this.vehicle = createVehicleState(this.trackIndex, 0, 0);
		this.timing = new LapTimer();
		this.scratchProjection = createEmptyTrackProjection();
	}

	setTuning(tuning: VehicleTuning): void {
		this.tuning = tuning;
	}

	step(dt: number, input: InputFrame): SessionStepEvents {
		if (this.paused || this.sessionComplete) {
			return EMPTY_STEP_EVENTS;
		}

		const prevS = this.vehicle.trackS;
		if (input.resetPressed) {
			resetVehicleToCenterline(this.vehicle, this.trackIndex);
			this.prevHitBarrier = false;
			return EMPTY_STEP_EVENTS;
		}

		stepVehicle(this.vehicle, input, this.trackIndex, dt, this.scratchProjection, this.tuning);
		const timingEvents = this.timing.step(dt, prevS, this.vehicle.trackS);
		const hitBarrierEdge = this.vehicle.hitBarrier && !this.prevHitBarrier;
		this.prevHitBarrier = this.vehicle.hitBarrier;

		let sessionCompleted = false;
		if (timingEvents.completedLapTime !== null) {
			this.lapTimes.push(timingEvents.completedLapTime);
			if (this.lapTimes.length >= this.definition.targetLaps) {
				this.sessionComplete = true;
				sessionCompleted = true;
			}
		}

		return {
			completedLapTime: timingEvents.completedLapTime,
			completedSector: timingEvents.completedSector,
			completedSectorTime: timingEvents.completedSectorTime,
			isNewBestLap: timingEvents.isNewBestLap,
			hitBarrierEdge,
			sessionCompleted
		};
	}

	restart(preserveBest = false): void {
		const fresh = createVehicleState(this.trackIndex, 0, 0);
		Object.assign(this.vehicle, fresh);
		this.timing.reset(preserveBest);
		this.prevHitBarrier = false;
		this.paused = false;
		this.sessionComplete = false;
		this.lapTimes = [];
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
		out.lap = Math.min(timingSnap.lap, this.definition.targetLaps);
		out.targetLaps = this.definition.targetLaps;
		out.currentLapTime = timingSnap.currentLapTime;
		out.bestLapTime = timingSnap.bestLapTime;
		out.lastLapTime = timingSnap.lastLapTime;
		out.liveDelta = timingSnap.liveDelta;
		out.currentSector = timingSnap.currentSector;
		out.trackS = this.vehicle.trackS;
		out.playerX = this.vehicle.x;
		out.playerZ = this.vehicle.z;
		out.paused = this.paused;
		out.completedLapsCount = this.lapTimes.length;
		return out;
	}
}
