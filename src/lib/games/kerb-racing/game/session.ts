import {
	AI_ROSTER,
	createAiDriverRuntime,
	stepAiControl,
	type AiDriverRuntime
} from '#lib/games/kerb-racing/ai/driver.js';
import { RacingLineProfile } from '#lib/games/kerb-racing/ai/racing-line.js';
import { LapGhostRecorder, RewindRingBuffer } from '#lib/games/kerb-racing/game/ghost.js';
import {
	advanceUnwrappedProgress,
	type RaceEntrantState,
	type StandingSummaryRow,
	updateRaceStandings
} from '#lib/games/kerb-racing/game/standings.js';
import {
	type ActiveLapState,
	LapTimer,
	type SectorNumber
} from '#lib/games/kerb-racing/game/timing.js';
import {
	DEFAULT_VEHICLE_TUNING,
	resolveVehicleTuning,
	type VehicleTuning
} from '#lib/games/kerb-racing/physics/catalog.js';
import {
	computeSlipstreamFactor,
	resolveCarCollisions
} from '#lib/games/kerb-racing/physics/collisions.js';
import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { VehicleControlInput, VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import {
	createVehicleState,
	resetVehicleToCenterline,
	stepVehicle
} from '#lib/games/kerb-racing/physics/vehicle.js';
import type { SessionMode } from '#lib/games/kerb-racing/progression/types.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import type {
	SurfaceType,
	TrackDefinition,
	TrackProjection
} from '#lib/games/kerb-racing/track/types.js';
import { createEmptyInputFrame, type InputFrame } from '#lib/platform/input/types.js';

export type LaunchRating = 'perfect' | 'good' | 'wheelspin' | 'standard';

export interface OpponentDotSnapshot {
	x: number;
	z: number;
	liveryHex: string;
}

export interface TelemetrySnapshot {
	mode: SessionMode;
	speedKmh: number;
	speedMps: number;
	gear: number;
	rpmNormalized: number;
	throttle: number;
	slipAngle: number;
	surface: SurfaceType;
	onKerb: boolean;
	hitBarrier: boolean;
	slipstreaming: boolean;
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
	position: number;
	gridCount: number;
	gapToLeaderSeconds: number;
	countdownActive: boolean;
	lightsLit: number;
	lightsOutActive: boolean;
	launchRpmNormalized: number;
	opponentDots: OpponentDotSnapshot[];
	opponentCount: number;
	ghostActive: boolean;
	rewinding: boolean;
	rewindFillRatio: number;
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
	countdownTick: boolean;
	lightsOut: boolean;
	launchRating: LaunchRating | null;
}

export interface AiRacerSlot {
	readonly runtime: AiDriverRuntime;
	readonly tuning: VehicleTuning;
	readonly timer: LapTimer;
	readonly vehicle: VehicleState;
	readonly entry: RaceEntrantState;
}

const EMPTY_STEP_EVENTS: SessionStepEvents = {
	completedLapTime: null,
	completedSector: null,
	completedSectorTime: null,
	isNewBestLap: false,
	hitBarrierEdge: false,
	sessionCompleted: false,
	countdownTick: false,
	lightsOut: false,
	launchRating: null
};

const LIGHT_STEP_SEC = 0.3;
const LIGHTS_HOLD_SEC = 0.26;
const GRID_LEAD_METERS = 12;
const GRID_ROW_SPACING_METERS = 7.5;
const GRID_LANE_OFFSET_METERS = 2.2;

function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

function wrapS(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

function evaluateLaunchBand(rpmNorm: number): { rating: LaunchRating; launchSpeed: number } {
	if (rpmNorm >= 0.6 && rpmNorm <= 0.82) {
		return { rating: 'perfect', launchSpeed: 20 };
	}
	if (rpmNorm >= 0.35 && rpmNorm < 0.6) {
		return { rating: 'good', launchSpeed: 12 };
	}
	if (rpmNorm > 0.82) {
		return { rating: 'wheelspin', launchSpeed: 6 };
	}
	return { rating: 'standard', launchSpeed: 0 };
}

/**
 * Pure simulation session orchestrating player + AI opponents, staggered grid starts,
 * F1 5-red-light launch control, slipstream drafting, car-to-car collisions, and standings.
 */
export class RaceSession {
	readonly definition: TrackDefinition;
	readonly trackIndex: TrackSpatialIndex;
	readonly racingLine: RacingLineProfile;
	readonly mode: SessionMode;
	readonly timing: LapTimer;
	readonly ghostRecorder = new LapGhostRecorder();
	readonly rewindBuffer = new RewindRingBuffer();

	vehicle: VehicleState;
	ghostVehicle: VehicleState;
	ghostActive = false;
	rewinding = false;
	vehicles: VehicleState[] = [];
	aiSlots: AiRacerSlot[] = [];
	standings: RaceEntrantState[] = [];

	paused = false;
	sessionComplete = false;
	lapTimes: number[] = [];
	countdownActive = false;
	lightsLit = 0;
	lightsOutBannerTimer = 0;
	launchRpmNormalized = 0.15;
	slipstreaming = false;
	raceElapsedTime = 0;

	private tuning: VehicleTuning;
	private playerLiveryHex: string;
	private lightTimer = 0;
	private prevHitBarrier = false;
	private rewindStepToggle = false;
	private slipstreamBuf = new Float64Array(8);
	private playerEntry: RaceEntrantState;

	private readonly scratchProjection: TrackProjection = createEmptyTrackProjection();
	private readonly aiInputScratch: VehicleControlInput = createEmptyInputFrame();
	private readonly lapStateScratch: ActiveLapState = {
		lap: 1,
		currentLapTime: 0,
		highestSector: 0,
		sector1Time: null,
		sector2Time: null
	};

	constructor(
		definition: TrackDefinition,
		tuning: VehicleTuning = DEFAULT_VEHICLE_TUNING,
		mode: SessionMode = 'race',
		playerLiveryHex = '#b92b27'
	) {
		this.definition = definition;
		this.tuning = tuning;
		this.mode = mode;
		this.playerLiveryHex = playerLiveryHex;
		this.trackIndex = new TrackSpatialIndex(definition);
		this.racingLine = new RacingLineProfile(this.trackIndex);
		this.timing = new LapTimer();

		this.playerEntry = this.createEntrant('player', 'You', true, playerLiveryHex, 1, 0);
		this.vehicle = createVehicleState(this.trackIndex, 0, 0);
		this.ghostVehicle = createVehicleState(this.trackIndex, 0, 0);
		this.initGrid();
	}

	setTuning(tuning: VehicleTuning): void {
		this.tuning = tuning;
	}

	setPlayerLivery(liveryHex: string): void {
		this.playerLiveryHex = liveryHex;
		this.playerEntry.liveryHex = liveryHex;
	}

	private createEntrant(
		id: string,
		name: string,
		isPlayer: boolean,
		liveryHex: string,
		position: number,
		unwrappedProgress: number
	): RaceEntrantState {
		return {
			id,
			name,
			isPlayer,
			liveryHex,
			lap: 1,
			trackS: 0,
			unwrappedProgress,
			finished: false,
			finishTime: null,
			bestLapTime: null,
			position,
			gapToLeaderSeconds: 0
		};
	}

	private computeGridSlot(slotIndex: number): { s: number; d: number; progress: number } {
		if (this.mode === 'time-trial') {
			return { s: 0, d: 0, progress: 0 };
		}
		const backMeters = GRID_LEAD_METERS + slotIndex * GRID_ROW_SPACING_METERS;
		const progress = -backMeters / this.trackIndex.totalLength;
		const s = wrapS(progress);
		const d = slotIndex % 2 === 0 ? -GRID_LANE_OFFSET_METERS : GRID_LANE_OFFSET_METERS;
		return { s, d, progress };
	}

	private initGrid(): void {
		const gridCount = this.mode === 'race' ? Math.min(8, Math.max(2, this.definition.gridSize)) : 1;
		const playerSlotIndex = gridCount - 1;
		const playerGrid = this.computeGridSlot(playerSlotIndex);

		const freshPlayer = createVehicleState(this.trackIndex, playerGrid.s, playerGrid.d);
		Object.assign(this.vehicle, freshPlayer);

		this.playerEntry = this.createEntrant(
			'player',
			'You',
			true,
			this.playerLiveryHex,
			playerSlotIndex + 1,
			playerGrid.progress
		);
		this.playerEntry.trackS = this.vehicle.trackS;

		this.vehicles = [this.vehicle];
		this.aiSlots = [];
		this.standings = [this.playerEntry];

		if (this.mode === 'race') {
			for (let slot = 0; slot < playerSlotIndex; slot += 1) {
				const spec = AI_ROSTER[slot % AI_ROSTER.length];
				const grid = this.computeGridSlot(slot);
				const aiVehicle = createVehicleState(this.trackIndex, grid.s, grid.d);
				const aiEntry = this.createEntrant(
					spec.id,
					spec.name,
					false,
					spec.liveryHex,
					slot + 1,
					grid.progress
				);
				aiEntry.trackS = aiVehicle.trackS;

				this.vehicles.push(aiVehicle);
				this.standings.push(aiEntry);
				this.aiSlots.push({
					runtime: createAiDriverRuntime(spec, slot),
					tuning: resolveVehicleTuning(spec.carId, 'sport'),
					timer: new LapTimer(),
					vehicle: aiVehicle,
					entry: aiEntry
				});
			}
			updateRaceStandings(this.standings, this.trackIndex.totalLength);
			this.countdownActive = true;
			this.lightsLit = 0;
			this.lightTimer = LIGHT_STEP_SEC;
		} else {
			this.countdownActive = false;
			this.lightsLit = 0;
			this.lightTimer = 0;
		}

		this.lightsOutBannerTimer = 0;
		this.launchRpmNormalized = 0.15;
		this.slipstreaming = false;
		this.raceElapsedTime = 0;
		this.prevHitBarrier = false;
		this.rewinding = false;
		this.rewindStepToggle = false;
		this.ghostActive = false;
		this.rewindBuffer.clear();
		this.slipstreamBuf.fill(0);
	}

	private stepCountdown(dt: number, input: InputFrame): SessionStepEvents {
		const targetNorm = input.throttle > 0.1 ? 0.98 : 0.15;
		const rate = input.throttle > 0.1 ? 2.8 : 3.6;
		this.launchRpmNormalized += (targetNorm - this.launchRpmNormalized) * clamp(rate * dt, 0, 1);

		const idle = VEHICLE_CONSTANTS.idleRpm;
		const max = VEHICLE_CONSTANTS.maxRpm;
		this.vehicle.rpm = idle + this.launchRpmNormalized * (max - idle);
		this.vehicle.throttleApplied = input.throttle;

		let countdownTick = false;
		let lightsOut = false;
		let launchRating: LaunchRating | null = null;

		this.lightTimer -= dt;
		if (this.lightTimer <= 0) {
			if (this.lightsLit < 5) {
				this.lightsLit += 1;
				countdownTick = true;
				this.lightTimer = this.lightsLit < 5 ? LIGHT_STEP_SEC : LIGHTS_HOLD_SEC;
			} else {
				this.countdownActive = false;
				this.lightsOutBannerTimer = 0.65;
				lightsOut = true;

				const launch = evaluateLaunchBand(this.launchRpmNormalized);
				launchRating = launch.rating;
				if (launch.launchSpeed > 0) {
					const fx = -Math.sin(this.vehicle.yaw);
					const fz = -Math.cos(this.vehicle.yaw);
					this.vehicle.vx = fx * launch.launchSpeed;
					this.vehicle.vz = fz * launch.launchSpeed;
					this.vehicle.speed = launch.launchSpeed;
					this.vehicle.forwardSpeed = launch.launchSpeed;
				}
			}
		}

		return {
			...EMPTY_STEP_EVENTS,
			countdownTick,
			lightsOut,
			launchRating
		};
	}

	private stepAiRacers(dt: number): void {
		for (let i = 0; i < this.aiSlots.length; i += 1) {
			const slot = this.aiSlots[i];
			const v = slot.vehicle;
			const prevS = v.trackS;

			stepAiControl(
				slot.runtime,
				v,
				this.vehicles,
				this.racingLine,
				this.trackIndex,
				dt,
				this.aiInputScratch
			);
			const slipBoost = this.slipstreamBuf[i + 1];
			stepVehicle(
				v,
				this.aiInputScratch,
				this.trackIndex,
				dt,
				this.scratchProjection,
				slot.tuning,
				slipBoost
			);

			advanceUnwrappedProgress(slot.entry, prevS, v.trackS);
			const aiTiming = slot.timer.step(dt, prevS, v.trackS);
			slot.entry.lap = Math.min(slot.timer.getSnapshot(v.trackS).lap, this.definition.targetLaps);
			if (aiTiming.completedLapTime !== null) {
				if (slot.entry.bestLapTime === null || aiTiming.completedLapTime < slot.entry.bestLapTime) {
					slot.entry.bestLapTime = aiTiming.completedLapTime;
				}
				if (
					!slot.entry.finished &&
					slot.entry.unwrappedProgress >= this.definition.targetLaps - 0.15
				) {
					slot.entry.finished = true;
					slot.entry.finishTime = this.raceElapsedTime;
				}
			}
		}
	}

	private stepTimeTrialRewind(): SessionStepEvents {
		this.rewindStepToggle = !this.rewindStepToggle;
		if (this.rewindStepToggle && this.rewindBuffer.getCount() > 0) {
			const popped = this.rewindBuffer.popInto(this.vehicle, this.lapStateScratch);
			if (popped.popped) {
				this.timing.restoreActiveState(this.lapStateScratch);
				this.playerEntry.unwrappedProgress = popped.unwrappedProgress;
				this.playerEntry.trackS = this.vehicle.trackS;
				this.ghostRecorder.truncateAfterTime(this.lapStateScratch.currentLapTime);
			}
		}
		this.rewinding = true;
		if (this.ghostRecorder.hasBestGhost()) {
			this.ghostActive = this.ghostRecorder.sampleBestInto(
				this.timing.getSnapshot(this.vehicle.trackS).currentLapTime,
				this.ghostVehicle
			);
		}
		return EMPTY_STEP_EVENTS;
	}

	step(dt: number, input: InputFrame): SessionStepEvents {
		if (this.paused || this.sessionComplete) {
			return EMPTY_STEP_EVENTS;
		}

		if (this.lightsOutBannerTimer > 0) {
			this.lightsOutBannerTimer = Math.max(0, this.lightsOutBannerTimer - dt);
		}

		if (this.countdownActive) {
			return this.stepCountdown(dt, input);
		}

		if (this.mode === 'time-trial' && input.rewindHeld && this.rewindBuffer.getCount() > 0) {
			return this.stepTimeTrialRewind();
		}
		this.rewinding = false;

		this.raceElapsedTime += dt;

		if (input.resetPressed) {
			resetVehicleToCenterline(this.vehicle, this.trackIndex);
			this.prevHitBarrier = false;
			if (this.mode === 'time-trial') {
				this.rewindBuffer.clear();
			}
			return EMPTY_STEP_EVENTS;
		}

		for (let i = 0; i < this.vehicles.length; i += 1) {
			this.slipstreamBuf[i] =
				this.vehicles.length > 1
					? computeSlipstreamFactor(i, this.vehicles, this.trackIndex.totalLength)
					: 0;
		}
		this.slipstreaming = this.slipstreamBuf[0] > 0.12;

		const prevPlayerS = this.vehicle.trackS;
		stepVehicle(
			this.vehicle,
			input,
			this.trackIndex,
			dt,
			this.scratchProjection,
			this.tuning,
			this.slipstreamBuf[0]
		);

		advanceUnwrappedProgress(this.playerEntry, prevPlayerS, this.vehicle.trackS);
		const timingEvents = this.timing.step(dt, prevPlayerS, this.vehicle.trackS);
		this.playerEntry.lap = Math.min(
			this.timing.getSnapshot(this.vehicle.trackS).lap,
			this.definition.targetLaps
		);

		this.stepAiRacers(dt);

		const carImpact =
			this.vehicles.length > 1
				? resolveCarCollisions(this.vehicles, this.trackIndex, this.scratchProjection)
				: 0;
		const anyCollision = this.vehicle.hitBarrier || carImpact > 2.2;
		const hitBarrierEdge = anyCollision && !this.prevHitBarrier;
		this.prevHitBarrier = anyCollision;

		let sessionCompleted = false;
		if (timingEvents.completedLapTime !== null) {
			this.lapTimes.push(timingEvents.completedLapTime);
			if (
				this.playerEntry.bestLapTime === null ||
				timingEvents.completedLapTime < this.playerEntry.bestLapTime
			) {
				this.playerEntry.bestLapTime = timingEvents.completedLapTime;
			}
			if (this.mode === 'time-trial') {
				if (timingEvents.isNewBestLap) {
					this.ghostRecorder.promoteCurrentLapToBest();
				} else {
					this.ghostRecorder.resetCurrentLap();
				}
			}
			if (this.lapTimes.length >= this.definition.targetLaps) {
				this.playerEntry.finished = true;
				this.playerEntry.finishTime = this.raceElapsedTime;
				this.sessionComplete = true;
				sessionCompleted = true;
			}
		} else if (this.mode === 'time-trial') {
			this.timing.copyActiveState(this.lapStateScratch);
			this.ghostRecorder.record(this.lapStateScratch.currentLapTime, this.vehicle, dt);
			this.rewindBuffer.capture(
				this.vehicle,
				this.lapStateScratch,
				this.playerEntry.unwrappedProgress,
				dt
			);
		}

		if (this.mode === 'time-trial' && this.ghostRecorder.hasBestGhost()) {
			this.timing.copyActiveState(this.lapStateScratch);
			this.ghostActive = this.ghostRecorder.sampleBestInto(
				this.lapStateScratch.currentLapTime,
				this.ghostVehicle
			);
		} else {
			this.ghostActive = false;
		}

		if (this.vehicles.length > 1) {
			updateRaceStandings(this.standings, this.trackIndex.totalLength);
		}

		return {
			completedLapTime: timingEvents.completedLapTime,
			completedSector: timingEvents.completedSector,
			completedSectorTime: timingEvents.completedSectorTime,
			isNewBestLap: timingEvents.isNewBestLap,
			hitBarrierEdge,
			sessionCompleted,
			countdownTick: false,
			lightsOut: false,
			launchRating: null
		};
	}

	restart(preserveBest = false): void {
		this.timing.reset(preserveBest);
		if (preserveBest) {
			this.ghostRecorder.resetCurrentLap();
		} else {
			this.ghostRecorder.resetAll();
		}
		this.paused = false;
		this.sessionComplete = false;
		this.lapTimes = [];
		this.initGrid();
	}

	setPaused(paused: boolean): void {
		this.paused = paused;
	}

	togglePause(): boolean {
		this.paused = !this.paused;
		return this.paused;
	}

	buildStandingSummary(): StandingSummaryRow[] {
		return this.standings.map((e) => ({
			id: e.id,
			name: e.name,
			isPlayer: e.isPlayer,
			liveryHex: e.liveryHex,
			position: e.position,
			finishTime: e.finishTime,
			bestLapTime: e.bestLapTime,
			gapToLeaderSeconds: e.gapToLeaderSeconds,
			finished: e.finished
		}));
	}

	readTelemetry(out: TelemetrySnapshot): TelemetrySnapshot {
		const timingSnap = this.timing.getSnapshot(this.vehicle.trackS);
		out.mode = this.mode;
		out.speedKmh = Math.round(this.vehicle.speed * 3.6);
		out.speedMps = this.vehicle.speed;
		out.gear = this.vehicle.gear;
		out.rpmNormalized = Math.max(0, Math.min(1, (this.vehicle.rpm - 2200) / (8800 - 2200)));
		out.throttle = this.vehicle.throttleApplied;
		out.slipAngle = this.vehicle.slipAngle;
		out.surface = this.vehicle.surface;
		out.onKerb = this.vehicle.onKerb;
		out.hitBarrier = this.vehicle.hitBarrier;
		out.slipstreaming = this.slipstreaming;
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
		out.position = this.playerEntry.position;
		out.gridCount = this.vehicles.length;
		out.gapToLeaderSeconds = this.playerEntry.gapToLeaderSeconds;
		out.countdownActive = this.countdownActive;
		out.lightsLit = this.lightsLit;
		out.lightsOutActive = this.lightsOutBannerTimer > 0;
		out.launchRpmNormalized = this.launchRpmNormalized;
		out.ghostActive = this.ghostActive;
		out.rewinding = this.rewinding;
		out.rewindFillRatio = this.rewindBuffer.getFillRatio();
		out.paused = this.paused;
		out.completedLapsCount = this.lapTimes.length;

		const aiCount = this.aiSlots.length;
		while (out.opponentDots.length < aiCount) {
			out.opponentDots.push({ x: 0, z: 0, liveryHex: '#575753' });
		}
		for (let i = 0; i < aiCount; i += 1) {
			const slot = this.aiSlots[i];
			out.opponentDots[i].x = slot.vehicle.x;
			out.opponentDots[i].z = slot.vehicle.z;
			out.opponentDots[i].liveryHex = slot.entry.liveryHex;
		}
		out.opponentCount = aiCount;
		return out;
	}
}

export class FreeDriveSession extends RaceSession {
	constructor(definition: TrackDefinition, tuning: VehicleTuning = DEFAULT_VEHICLE_TUNING) {
		super(definition, tuning, 'time-trial');
	}
}
