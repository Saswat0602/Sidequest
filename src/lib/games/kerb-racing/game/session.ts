import { AI_ROSTER, createAiDriverRuntime } from '#lib/games/kerb-racing/ai/driver.js';
import { RacingLineProfile } from '#lib/games/kerb-racing/ai/racing-line.js';
import { LapGhostRecorder } from '#lib/games/kerb-racing/game/ghost.js';
import { RewindRingBuffer } from '#lib/games/kerb-racing/game/rewind-buffer.js';
import {
	stepAiRacerSlots,
	stepRaceLaunchCountdown
} from '#lib/games/kerb-racing/game/session-ai.js';
import {
	type AiRacerSlot,
	buildSessionStandingSummary,
	createRaceEntrant,
	EMPTY_STEP_EVENTS,
	type LaunchRating,
	type OpponentDotSnapshot,
	populateSessionTelemetry,
	type SessionStepEvents,
	type TelemetrySnapshot
} from '#lib/games/kerb-racing/game/session-types.js';
import {
	advanceUnwrappedProgress,
	estimateCircuitReferenceSpeed,
	type RaceEntrantState,
	type StandingSummaryRow,
	updateRaceStandings
} from '#lib/games/kerb-racing/game/standings.js';
import { type ActiveLapState, LapTimer } from '#lib/games/kerb-racing/game/timing.js';
import {
	DEFAULT_VEHICLE_TUNING,
	resolveVehicleTuning,
	type VehicleTuning
} from '#lib/games/kerb-racing/physics/catalog.js';
import {
	computeSlipstreamFactor,
	resolveCarCollisions
} from '#lib/games/kerb-racing/physics/collisions.js';
import type { VehicleControlInput, VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import {
	createVehicleState,
	resetVehicleToCenterline,
	stepVehicle
} from '#lib/games/kerb-racing/physics/vehicle.js';
import {
	MAX_GRID_RIVALS,
	type AiDifficultyId,
	type RaceConfig,
	type SessionMode,
	type TransmissionMode
} from '#lib/games/kerb-racing/progression/types.js';
import { buildDirectedTrack } from '#lib/games/kerb-racing/track/direction.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import type {
	TrackDefinition,
	TrackDirection,
	TrackProjection
} from '#lib/games/kerb-racing/track/types.js';
import { createEmptyInputFrame, type InputFrame } from '#lib/platform/input/types.js';

export type {
	AiRacerSlot,
	LaunchRating,
	OpponentDotSnapshot,
	SessionStepEvents,
	TelemetrySnapshot
};

const LIGHT_STEP_SEC = 0.3;
const LIGHTS_HOLD_SEC = 0.26;
const GRID_LEAD_METERS = 12;
const GRID_ROW_SPACING_METERS = 7.5;
const GRID_LANE_OFFSET_METERS = 2.2;
const POST_LEADER_DNF_GRACE_SEC = 20;
const ALL_AI_FINISHED_DNF_DELAY_SEC = 3;

function wrapS(s: number): number {
	const wrapped = s % 1;
	return wrapped < 0 ? wrapped + 1 : wrapped;
}

/**
 * Pure simulation session orchestrating player + AI opponents, staggered grid starts,
 * F1 5-red-light launch control, slipstream drafting, car-to-car collisions, and standings.
 */
export class RaceSession {
	readonly definition: TrackDefinition;
	readonly direction: TrackDirection;
	readonly targetLaps: number;
	readonly aiDifficulty: AiDifficultyId;
	readonly gridRivals: number;
	readonly racingLineEnabled: boolean;
	readonly transmission: TransmissionMode;
	readonly trackIndex: TrackSpatialIndex;
	readonly racingLine: RacingLineProfile;
	readonly mode: SessionMode;
	readonly timing: LapTimer;
	readonly ghostRecorder: LapGhostRecorder;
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
	wallHits = 0;
	lapWallHits = 0;
	lastCompletedLapWallHits = 0;
	lapInvalidated = false;
	lastCompletedLapInvalidated = false;
	wrongWay = false;
	private offTrackDurationSec = 0;
	countdownActive = false;
	lightsLit = 0;
	lightsOutBannerTimer = 0;
	launchRpmNormalized = 0.15;
	slipstreaming = false;
	raceElapsedTime = 0;
	dnfCountdownSeconds: number | null = null;
	playerDnf = false;

	private tuning: VehicleTuning;
	private playerLiveryHex: string;
	private referenceSpeedMps: number;
	lightTimer = 0;
	private prevHitBarrier = false;
	private prevWallContact = false;
	private rewindStepToggle = false;
	private slipstreamBuf = new Float64Array(MAX_GRID_RIVALS + 1);
	private finishedBuf = new Uint8Array(MAX_GRID_RIVALS + 1);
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
		playerLiveryHex = '#b92b27',
		config?: Partial<RaceConfig>
	) {
		this.direction = config?.direction ?? 'forward';
		this.definition = buildDirectedTrack(definition, this.direction);
		this.targetLaps = config?.laps ?? this.definition.targetLaps;
		this.aiDifficulty = config?.aiDifficulty ?? 'club';
		const rawRivals = config?.gridRivals ?? Math.max(1, this.definition.gridSize - 1);
		this.gridRivals = Math.max(0, Math.min(MAX_GRID_RIVALS, Math.floor(rawRivals)));
		this.racingLineEnabled = config?.racingLineEnabled ?? true;
		this.transmission = config?.transmission ?? 'auto';
		this.tuning = tuning;
		this.mode = mode;
		this.ghostRecorder = new LapGhostRecorder(mode === 'time-trial');
		this.playerLiveryHex = playerLiveryHex;
		this.trackIndex = new TrackSpatialIndex(this.definition);
		this.referenceSpeedMps = estimateCircuitReferenceSpeed(
			this.trackIndex.totalLength,
			this.definition.parTimes.silver,
			this.tuning.car.topSpeedScale
		);
		this.racingLine = new RacingLineProfile(this.trackIndex, 256, {
			maxStraightSpeed: Math.max(58, this.tuning.car.gearTopSpeeds[5] * 0.96),
			safeLatAccel: 14.5 * Math.min(1.4, this.tuning.car.gripScale),
			baseBrakeDecel: 15.8 * Math.min(1.5, this.tuning.car.brakeScale)
		});
		this.timing = new LapTimer();

		this.playerEntry = createRaceEntrant('player', 'You', true, playerLiveryHex, 1, 0);
		this.vehicle = createVehicleState(this.trackIndex, 0, 0);
		this.ghostVehicle = createVehicleState(this.trackIndex, 0, 0);
		this.initGrid();
	}

	setTuning(tuning: VehicleTuning): void {
		this.tuning = tuning;
		this.referenceSpeedMps = estimateCircuitReferenceSpeed(
			this.trackIndex.totalLength,
			this.definition.parTimes.silver,
			tuning.car.topSpeedScale
		);
	}

	setPlayerLivery(liveryHex: string): void {
		this.playerLiveryHex = liveryHex;
		this.playerEntry.liveryHex = liveryHex;
	}

	private computeGridSlot(slotIndex: number): { s: number; d: number; progress: number } {
		if (this.mode === 'time-trial') return { s: 0, d: 0, progress: 0 };
		const backMeters = GRID_LEAD_METERS + slotIndex * GRID_ROW_SPACING_METERS;
		const progress = -backMeters / this.trackIndex.totalLength;
		const s = wrapS(progress);
		const d = slotIndex % 2 === 0 ? -GRID_LANE_OFFSET_METERS : GRID_LANE_OFFSET_METERS;
		return { s, d, progress };
	}

	private initGrid(): void {
		const gridCount = this.mode === 'race' ? Math.max(1, this.gridRivals + 1) : 1;
		const playerSlotIndex = gridCount - 1;
		const playerGrid = this.computeGridSlot(playerSlotIndex);

		Object.assign(this.vehicle, createVehicleState(this.trackIndex, playerGrid.s, playerGrid.d));
		this.playerEntry = createRaceEntrant(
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
				const aiEntry = createRaceEntrant(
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
					runtime: createAiDriverRuntime(spec, slot, this.aiDifficulty),
					tuning: resolveVehicleTuning(spec.carId, 'sport'),
					timer: new LapTimer(),
					vehicle: aiVehicle,
					entry: aiEntry,
					completedLaps: 0
				});
			}
			updateRaceStandings(this.standings, this.trackIndex.totalLength, this.referenceSpeedMps);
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
		this.dnfCountdownSeconds = null;
		this.playerDnf = false;
		this.wallHits = 0;
		this.lapWallHits = 0;
		this.lastCompletedLapWallHits = 0;
		this.lapInvalidated = false;
		this.lastCompletedLapInvalidated = false;
		this.wrongWay = false;
		this.offTrackDurationSec = 0;
		this.prevHitBarrier = false;
		this.prevWallContact = false;
		this.rewinding = false;
		this.rewindStepToggle = false;
		this.ghostActive = false;
		this.rewindBuffer.clear();
		this.slipstreamBuf.fill(0);
		this.finishedBuf.fill(0);
	}

	private stepCountdown(dt: number, input: InputFrame): SessionStepEvents {
		return stepRaceLaunchCountdown(this, this.vehicle, dt, input, LIGHT_STEP_SEC, LIGHTS_HOLD_SEC);
	}

	private stepAiRacers(dt: number): void {
		stepAiRacerSlots({
			aiSlots: this.aiSlots,
			vehicles: this.vehicles,
			racingLine: this.racingLine,
			trackIndex: this.trackIndex,
			targetLaps: this.targetLaps,
			raceElapsedTime: this.raceElapsedTime,
			dt,
			aiInputScratch: this.aiInputScratch,
			scratchProjection: this.scratchProjection,
			slipstreamBuf: this.slipstreamBuf
		});
	}

	private stepTimeTrialRewind(): SessionStepEvents {
		this.rewindStepToggle = !this.rewindStepToggle;
		if (this.rewindStepToggle && this.rewindBuffer.getCount() > 0) {
			const popped = this.rewindBuffer.popInto(this.vehicle, this.lapStateScratch);
			if (popped.popped) {
				this.timing.restoreActiveState(this.lapStateScratch, this.vehicle.trackS);
				this.playerEntry.unwrappedProgress = popped.unwrappedProgress;
				this.playerEntry.trackS = this.vehicle.trackS;
				this.ghostRecorder.truncateAfterTime(this.lapStateScratch.currentLapTime);
			}
		}
		this.lapInvalidated = true;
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
		if (this.paused || this.sessionComplete) return EMPTY_STEP_EVENTS;
		if (this.lightsOutBannerTimer > 0) {
			this.lightsOutBannerTimer = Math.max(0, this.lightsOutBannerTimer - dt);
		}
		if (this.countdownActive) return this.stepCountdown(dt, input);
		if (this.mode === 'time-trial' && input.rewindHeld && this.rewindBuffer.getCount() > 0) {
			return this.stepTimeTrialRewind();
		}
		this.rewinding = false;
		this.raceElapsedTime += dt;

		const playerReset = input.resetPressed;
		if (playerReset) {
			resetVehicleToCenterline(this.vehicle, this.trackIndex);
			this.prevHitBarrier = false;
			this.prevWallContact = false;
			if (this.mode === 'time-trial') this.rewindBuffer.clear();
		}

		this.finishedBuf[0] = this.playerEntry.finished ? 1 : 0;
		for (let i = 0; i < this.aiSlots.length; i += 1) {
			this.finishedBuf[i + 1] = this.aiSlots[i].entry.finished ? 1 : 0;
		}
		for (let i = 0; i < this.vehicles.length; i += 1) {
			this.slipstreamBuf[i] =
				this.vehicles.length > 1
					? computeSlipstreamFactor(i, this.vehicles, this.trackIndex.totalLength, this.finishedBuf)
					: 0;
		}
		this.slipstreaming = this.slipstreamBuf[0] > 0.12;

		const prevPlayerS = this.vehicle.trackS;
		if (!playerReset) {
			stepVehicle(
				this.vehicle,
				input,
				this.trackIndex,
				dt,
				this.scratchProjection,
				this.tuning,
				this.slipstreamBuf[0],
				this.transmission
			);
			const headingDot =
				-Math.sin(this.vehicle.yaw) * this.scratchProjection.tangent.x +
				-Math.cos(this.vehicle.yaw) * this.scratchProjection.tangent.z;
			this.wrongWay = this.vehicle.speed > 2.5 && headingDot < -0.35;
			if (
				(this.vehicle.surface === 'grass' || this.vehicle.surface === 'gravel') &&
				this.vehicle.speed > 10
			) {
				this.offTrackDurationSec += dt;
				if (this.offTrackDurationSec >= 1.2) {
					this.lapInvalidated = true;
				}
			} else {
				this.offTrackDurationSec = 0;
			}
		} else {
			this.wrongWay = false;
			this.offTrackDurationSec = 0;
		}

		advanceUnwrappedProgress(this.playerEntry, prevPlayerS, this.vehicle.trackS);
		const timingEvents = this.timing.step(dt, prevPlayerS, this.vehicle.trackS);
		this.playerEntry.lap = Math.min(
			this.timing.getSnapshot(this.vehicle.trackS).lap,
			this.targetLaps
		);

		this.stepAiRacers(dt);

		this.finishedBuf[0] = this.playerEntry.finished ? 1 : 0;
		for (let i = 0; i < this.aiSlots.length; i += 1) {
			this.finishedBuf[i + 1] = this.aiSlots[i].entry.finished ? 1 : 0;
		}
		const carImpact =
			this.vehicles.length > 1
				? resolveCarCollisions(
						this.vehicles,
						this.trackIndex,
						this.scratchProjection,
						this.finishedBuf
					)
				: 0;
		const anyCollision = this.vehicle.hitBarrier || carImpact > 2.2;
		const hitBarrierEdge = anyCollision && !this.prevHitBarrier;
		this.prevHitBarrier = anyCollision;
		if (this.vehicle.hitBarrier && !this.prevWallContact) {
			this.wallHits += 1;
			this.lapWallHits += 1;
		}
		this.prevWallContact = this.vehicle.hitBarrier;

		let sessionCompleted = false;
		let bestGhostUpdated = false;
		if (timingEvents.completedLapTime !== null) {
			this.lapTimes.push(timingEvents.completedLapTime);
			this.lastCompletedLapWallHits = this.lapWallHits;
			this.lastCompletedLapInvalidated = this.lapInvalidated;
			this.lapWallHits = 0;
			this.lapInvalidated = false;
			this.offTrackDurationSec = 0;
			if (
				(this.mode !== 'time-trial' || !this.lastCompletedLapInvalidated) &&
				(this.playerEntry.bestLapTime === null ||
					timingEvents.completedLapTime < this.playerEntry.bestLapTime)
			) {
				this.playerEntry.bestLapTime = timingEvents.completedLapTime;
			}
			if (this.mode === 'time-trial') {
				if (timingEvents.isNewBestLap && !this.lastCompletedLapInvalidated) {
					bestGhostUpdated = this.ghostRecorder.completeBestLap(
						timingEvents.completedLapTime,
						this.vehicle
					);
				} else this.ghostRecorder.resetCurrentLap();
			}
			if (this.lapTimes.length >= this.targetLaps) {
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
			updateRaceStandings(this.standings, this.trackIndex.totalLength, this.referenceSpeedMps);
		}

		if (this.mode === 'race' && this.aiSlots.length > 0 && !this.playerEntry.finished) {
			let finishedAiCount = 0;
			for (let i = 0; i < this.aiSlots.length; i += 1) {
				if (this.aiSlots[i].entry.finished) finishedAiCount += 1;
			}
			const allAiFinished = finishedAiCount === this.aiSlots.length;
			if (finishedAiCount > 0) {
				if (this.dnfCountdownSeconds === null) {
					this.dnfCountdownSeconds = allAiFinished
						? ALL_AI_FINISHED_DNF_DELAY_SEC
						: POST_LEADER_DNF_GRACE_SEC;
				} else if (allAiFinished && this.dnfCountdownSeconds > ALL_AI_FINISHED_DNF_DELAY_SEC) {
					this.dnfCountdownSeconds = ALL_AI_FINISHED_DNF_DELAY_SEC;
				}
				this.dnfCountdownSeconds = Math.max(0, this.dnfCountdownSeconds - dt);
				if (this.dnfCountdownSeconds <= 0) {
					this.playerDnf = true;
					this.sessionComplete = true;
					sessionCompleted = true;
				}
			}
		}

		return {
			completedLapTime: timingEvents.completedLapTime,
			completedSector: timingEvents.completedSector,
			completedSectorTime: timingEvents.completedSectorTime,
			isNewBestLap: timingEvents.isNewBestLap,
			bestGhostUpdated,
			hitBarrierEdge,
			sessionCompleted,
			countdownTick: false,
			lightsOut: false,
			launchRating: null
		};
	}

	restart(preserveBest = false): void {
		this.timing.reset(preserveBest);
		if (preserveBest) this.ghostRecorder.resetCurrentLap();
		else this.ghostRecorder.resetAll();
		this.paused = false;
		this.sessionComplete = false;
		this.lapTimes = [];
		this.wallHits = 0;
		this.lapWallHits = 0;
		this.lastCompletedLapWallHits = 0;
		this.lapInvalidated = false;
		this.lastCompletedLapInvalidated = false;
		this.wrongWay = false;
		this.offTrackDurationSec = 0;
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
		return buildSessionStandingSummary(this.standings);
	}

	readTelemetry(out: TelemetrySnapshot): TelemetrySnapshot {
		return populateSessionTelemetry(out, {
			mode: this.mode,
			vehicle: this.vehicle,
			timingSnap: this.timing.getSnapshot(this.vehicle.trackS),
			targetLaps: this.targetLaps,
			playerEntry: this.playerEntry,
			vehicleCount: this.vehicles.length,
			slipstreaming: this.slipstreaming,
			countdownActive: this.countdownActive,
			lightsLit: this.lightsLit,
			lightsOutActive: this.lightsOutBannerTimer > 0,
			launchRpmNormalized: this.launchRpmNormalized,
			ghostActive: this.ghostActive,
			rewinding: this.rewinding,
			rewindFillRatio: this.rewindBuffer.getFillRatio(),
			wrongWay: this.wrongWay,
			lapInvalidated: this.lapInvalidated,
			paused: this.paused,
			completedLapsCount: this.lapTimes.length,
			dnfCountdownSeconds: this.dnfCountdownSeconds,
			playerDnf: this.playerDnf,
			aiSlots: this.aiSlots
		});
	}
}

export class FreeDriveSession extends RaceSession {
	constructor(definition: TrackDefinition, tuning: VehicleTuning = DEFAULT_VEHICLE_TUNING) {
		super(definition, tuning, 'time-trial');
	}
}
