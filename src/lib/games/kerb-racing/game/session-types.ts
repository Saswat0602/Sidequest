import type { AiDriverRuntime } from '#lib/games/kerb-racing/ai/driver.js';
import type {
	RaceEntrantState,
	StandingSummaryRow
} from '#lib/games/kerb-racing/game/standings.js';
import type { LapTimer, SectorNumber } from '#lib/games/kerb-racing/game/timing.js';
import type { VehicleTuning } from '#lib/games/kerb-racing/physics/catalog.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import { computeMaxSteer, normalizeRpm } from '#lib/games/kerb-racing/physics/vehicle.js';
import type { SessionMode } from '#lib/games/kerb-racing/progression/types.js';
import type { SurfaceType } from '#lib/games/kerb-racing/track/types.js';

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
	brake: number;
	steer: number;
	maxSteer: number;
	slipAngle: number;
	tyreSlip: number;
	tyreHeat: number;
	drsActive: boolean;
	shiftLight: boolean;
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
	currentSectorSplits: readonly [number | null, number | null, number | null];
	lastSectorSplits: readonly [number | null, number | null, number | null];
	bestSectorSplits: readonly [number | null, number | null, number | null];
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
	wrongWay: boolean;
	lapInvalidated: boolean;
	paused: boolean;
	completedLapsCount: number;
	dnfCountdownSeconds: number | null;
	playerDnf: boolean;
}

export interface SessionStepEvents {
	completedLapTime: number | null;
	completedSector: SectorNumber | null;
	completedSectorTime: number | null;
	isNewBestLap: boolean;
	bestGhostUpdated: boolean;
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
	completedLaps: number;
}

export const EMPTY_STEP_EVENTS: SessionStepEvents = {
	completedLapTime: null,
	completedSector: null,
	completedSectorTime: null,
	isNewBestLap: false,
	bestGhostUpdated: false,
	hitBarrierEdge: false,
	sessionCompleted: false,
	countdownTick: false,
	lightsOut: false,
	launchRating: null
};

export function evaluateLaunchBand(rpmNorm: number): {
	rating: LaunchRating;
	launchSpeed: number;
} {
	if (rpmNorm >= 0.6 && rpmNorm <= 0.82) return { rating: 'perfect', launchSpeed: 4.5 };
	if (rpmNorm >= 0.35 && rpmNorm < 0.6) return { rating: 'good', launchSpeed: 2.5 };
	if (rpmNorm > 0.82) return { rating: 'wheelspin', launchSpeed: 0 };
	return { rating: 'standard', launchSpeed: 1.5 };
}

export function createRaceEntrant(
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

export function buildSessionStandingSummary(
	standings: readonly RaceEntrantState[]
): StandingSummaryRow[] {
	return standings.map((e) => ({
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

export function populateSessionTelemetry(
	out: TelemetrySnapshot,
	source: {
		readonly mode: SessionMode;
		readonly vehicle: VehicleState;
		readonly timingSnap: ReturnType<LapTimer['getSnapshot']>;
		readonly targetLaps: number;
		readonly playerEntry: RaceEntrantState;
		readonly vehicleCount: number;
		readonly slipstreaming: boolean;
		readonly countdownActive: boolean;
		readonly lightsLit: number;
		readonly lightsOutActive: boolean;
		readonly launchRpmNormalized: number;
		readonly ghostActive: boolean;
		readonly rewinding: boolean;
		readonly rewindFillRatio: number;
		readonly wrongWay: boolean;
		readonly lapInvalidated: boolean;
		readonly paused: boolean;
		readonly completedLapsCount: number;
		readonly dnfCountdownSeconds: number | null;
		readonly playerDnf: boolean;
		readonly aiSlots: readonly AiRacerSlot[];
	}
): TelemetrySnapshot {
	const v = source.vehicle;
	out.mode = source.mode;
	out.speedKmh = Math.round(v.speed * 3.6);
	out.speedMps = v.speed;
	out.gear = v.gear;
	out.rpmNormalized = normalizeRpm(v.rpm);
	out.throttle = v.throttleApplied;
	out.brake = v.brakeApplied;
	out.steer = v.steerAngle;
	out.maxSteer = computeMaxSteer(v.forwardSpeed);
	out.slipAngle = v.slipAngle;
	out.tyreSlip = v.tyreSlip;
	out.tyreHeat = v.tyreHeat;
	out.drsActive = v.drsActive;
	out.shiftLight = v.shiftLight;
	out.surface = v.surface;
	out.onKerb = v.onKerb;
	out.hitBarrier = v.hitBarrier;
	out.slipstreaming = source.slipstreaming;
	out.lap = Math.min(source.timingSnap.lap, source.targetLaps);
	out.targetLaps = source.targetLaps;
	out.currentLapTime = source.timingSnap.currentLapTime;
	out.bestLapTime = source.timingSnap.bestLapTime;
	out.lastLapTime = source.timingSnap.lastLapTime;
	out.liveDelta = source.timingSnap.liveDelta;
	out.currentSector = source.timingSnap.currentSector;
	out.currentSectorSplits = source.timingSnap.currentSectorSplits;
	out.lastSectorSplits = source.timingSnap.lastSectorSplits;
	out.bestSectorSplits = source.timingSnap.bestSectorSplits;
	out.trackS = v.trackS;
	out.playerX = v.x;
	out.playerZ = v.z;
	out.position = source.playerEntry.position;
	out.gridCount = source.vehicleCount;
	out.gapToLeaderSeconds = source.playerEntry.gapToLeaderSeconds;
	out.countdownActive = source.countdownActive;
	out.lightsLit = source.lightsLit;
	out.lightsOutActive = source.lightsOutActive;
	out.launchRpmNormalized = source.launchRpmNormalized;
	out.ghostActive = source.ghostActive;
	out.rewinding = source.rewinding;
	out.rewindFillRatio = source.rewindFillRatio;
	out.wrongWay = source.wrongWay;
	out.lapInvalidated = source.lapInvalidated;
	out.paused = source.paused;
	out.completedLapsCount = source.completedLapsCount;
	out.dnfCountdownSeconds = source.dnfCountdownSeconds;
	out.playerDnf = source.playerDnf;

	const aiCount = source.aiSlots.length;
	while (out.opponentDots.length < aiCount) {
		out.opponentDots.push({ x: 0, z: 0, liveryHex: '#575753' });
	}
	for (let i = 0; i < aiCount; i += 1) {
		const slot = source.aiSlots[i];
		out.opponentDots[i].x = slot.vehicle.x;
		out.opponentDots[i].z = slot.vehicle.z;
		out.opponentDots[i].liveryHex = slot.entry.liveryHex;
	}
	out.opponentCount = aiCount;
	return out;
}
