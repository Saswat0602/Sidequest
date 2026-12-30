import type { AudioTelemetry } from '#lib/games/kerb-racing/audio/types.js';
import type { SoundEngineHandle } from '#lib/games/kerb-racing/audio/sound-engine.js';
import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';
import type {
	HudState,
	SessionResultSummary
} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
import type { RaceSession, TelemetrySnapshot } from '#lib/games/kerb-racing/game/session.js';
import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import { normalizeRpm } from '#lib/games/kerb-racing/physics/vehicle.js';
import {
	MAX_GRID_RIVALS,
	type TrackAtmosphereMode
} from '#lib/games/kerb-racing/progression/types.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

export const MAX_KERB_GRID = MAX_GRID_RIVALS + 1;

export interface PoseSlot {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	roll: number;
	roadSlopePitch: number;
	suspensionHeave: number;
	steerAngle: number;
	wheelRotation: number;
	brakeApplied: number;
}

export function createPoseSlot(): PoseSlot {
	return {
		x: 0,
		y: 0,
		z: 0,
		yaw: 0,
		pitch: 0,
		roll: 0,
		roadSlopePitch: 0,
		suspensionHeave: 0,
		steerAngle: 0,
		wheelRotation: 0,
		brakeApplied: 0
	};
}

export function copyVehicleToPose(src: VehicleState, dst: PoseSlot): void {
	dst.x = src.x;
	dst.y = src.y;
	dst.z = src.z;
	dst.yaw = src.yaw;
	dst.pitch = src.pitch;
	dst.roll = src.roll;
	dst.roadSlopePitch = src.roadSlopePitch ?? 0;
	dst.suspensionHeave = src.suspensionHeave;
	dst.steerAngle = src.steerAngle;
	dst.wheelRotation = src.wheelRotation;
	dst.brakeApplied = src.brakeApplied;
}

export function syncSessionPoseSlots(
	session: RaceSession,
	prevPoses: readonly PoseSlot[],
	currPoses: readonly PoseSlot[]
): void {
	for (let i = 0; i < session.vehicles.length && i < MAX_KERB_GRID; i += 1) {
		copyVehicleToPose(session.vehicles[i], prevPoses[i]);
		copyVehicleToPose(session.vehicles[i], currPoses[i]);
	}
}

export function copyVehicleArrayToPoses(
	vehicles: readonly VehicleState[],
	targetPoses: readonly PoseSlot[]
): void {
	for (let i = 0; i < vehicles.length && i < MAX_KERB_GRID; i += 1) {
		copyVehicleToPose(vehicles[i], targetPoses[i]);
	}
}

export function wrapAngleDiff(target: number, current: number): number {
	const diff = target - current;
	return Math.atan2(Math.sin(diff), Math.cos(diff));
}

export function interpolatePoseInto(
	prev: PoseSlot,
	curr: PoseSlot,
	alpha: number,
	baseState: VehicleState,
	out: VehicleState
): VehicleState {
	Object.assign(out, baseState);
	out.x = prev.x + (curr.x - prev.x) * alpha;
	out.y = prev.y + (curr.y - prev.y) * alpha;
	out.z = prev.z + (curr.z - prev.z) * alpha;
	out.yaw = prev.yaw + wrapAngleDiff(curr.yaw, prev.yaw) * alpha;
	out.pitch = prev.pitch + (curr.pitch - prev.pitch) * alpha;
	out.roll = prev.roll + (curr.roll - prev.roll) * alpha;
	out.roadSlopePitch = prev.roadSlopePitch + (curr.roadSlopePitch - prev.roadSlopePitch) * alpha;
	out.suspensionHeave =
		prev.suspensionHeave + (curr.suspensionHeave - prev.suspensionHeave) * alpha;
	out.steerAngle = prev.steerAngle + (curr.steerAngle - prev.steerAngle) * alpha;
	out.wheelRotation = prev.wheelRotation + (curr.wheelRotation - prev.wheelRotation) * alpha;
	out.brakeApplied = curr.brakeApplied;
	return out;
}

export function isNightSceneActive(
	def: TrackDefinition,
	modeSetting: TrackAtmosphereMode
): boolean {
	return modeSetting === 'night' || (modeSetting === 'auto' && def.lighting.night);
}

export function createEmptyTelemetryScratch(): TelemetrySnapshot {
	return {
		mode: 'race',
		speedKmh: 0,
		speedMps: 0,
		gear: 1,
		rpmNormalized: 0,
		throttle: 0,
		brake: 0,
		steer: 0,
		maxSteer: VEHICLE_CONSTANTS.maxSteerLowSpeed,
		slipAngle: 0,
		tyreSlip: 0,
		tyreHeat: 0.15,
		drsActive: false,
		shiftLight: false,
		surface: 'asphalt',
		onKerb: false,
		hitBarrier: false,
		slipstreaming: false,
		lap: 1,
		targetLaps: 3,
		currentLapTime: 0,
		bestLapTime: null,
		lastLapTime: null,
		liveDelta: null,
		currentSector: 1,
		currentSectorSplits: [null, null, null],
		lastSectorSplits: [null, null, null],
		bestSectorSplits: [null, null, null],
		trackS: 0,
		playerX: 0,
		playerZ: 0,
		position: 1,
		gridCount: 1,
		gapToLeaderSeconds: 0,
		countdownActive: false,
		lightsLit: 0,
		lightsOutActive: false,
		launchRpmNormalized: 0.15,
		opponentDots: [],
		opponentCount: 0,
		ghostActive: false,
		rewinding: false,
		rewindFillRatio: 0,
		wrongWay: false,
		lapInvalidated: false,
		paused: false,
		completedLapsCount: 0,
		dnfCountdownSeconds: null,
		playerDnf: false
	};
}

export function createEmptyAudioScratch(): AudioTelemetry {
	return {
		speedMps: 0,
		rpmNormalized: 0,
		gear: 1,
		throttle: 0,
		brake: 0,
		slipAngle: 0,
		surface: 'asphalt',
		hitBarrierEdge: false,
		paused: true
	};
}

export function writeSessionAudioTelemetry(
	out: AudioTelemetry,
	session: RaceSession,
	hitBarrierEdge: boolean
): void {
	out.speedMps = session.vehicle.speed;
	out.rpmNormalized = session.countdownActive
		? session.launchRpmNormalized
		: normalizeRpm(session.vehicle.rpm);
	out.gear = session.vehicle.gear;
	out.throttle = session.vehicle.throttleApplied;
	out.brake = session.vehicle.brakeApplied;
	out.slipAngle = session.vehicle.slipAngle;
	out.surface = session.vehicle.surface;
	out.hitBarrierEdge = hitBarrierEdge;
	out.paused = session.rewinding;
}

export function buildSessionResultSummary(session: RaceSession): SessionResultSummary {
	const lapTimes = [...session.lapTimes];
	const bestLapSeconds = lapTimes.length > 0 ? Math.min(...lapTimes) : null;
	const totalLapSum = lapTimes.reduce((sum, t) => sum + t, 0);
	const totalTimeSeconds = session.raceElapsedTime > 0 ? session.raceElapsedTime : totalLapSum;
	const standings = session.buildStandingSummary();
	const playerRow = standings.find((r) => r.isPlayer);
	const dnf =
		session.mode === 'race' &&
		(session.playerDnf || !playerRow?.finished || session.lapTimes.length < session.targetLaps);
	return {
		trackId: session.definition.id,
		mode: session.mode,
		lapTimes,
		bestLapSeconds,
		totalTimeSeconds,
		playerPosition: playerRow?.position ?? 1,
		gridCount: session.vehicles.length,
		targetLaps: session.targetLaps,
		wallHits: session.wallHits,
		dnf,
		standings
	};
}

export function applyKerbStepEvents(input: {
	readonly session: RaceSession;
	readonly events: ReturnType<RaceSession['step']>;
	readonly hud: HudState;
	readonly sound: SoundEngineHandle | null;
	readonly syncHudNow: (dt?: number) => void;
	readonly onLapComplete?: (
		lapTimeSeconds: number,
		lapWallHits: number,
		lapInvalidated?: boolean
	) => void;
	readonly onBestGhostUpdated?: (lapTimeSeconds: number, samples: readonly GhostSample[]) => void;
	readonly onSessionFinish?: (summary: SessionResultSummary) => void;
}): void {
	const { session, events, hud, sound, syncHudNow } = input;
	if (events.countdownTick) {
		sound?.playCue('countdown_tick');
		syncHudNow(0);
	}
	if (events.lightsOut) {
		sound?.playCue('lights_out');
		hud.applyStepEvents(events);
		syncHudNow(0);
	}
	if (events.completedLapTime !== null) {
		hud.applyStepEvents(events);
		sound?.playCue(events.isNewBestLap ? 'best_lap' : 'lap');
		input.onLapComplete?.(
			events.completedLapTime,
			session.lastCompletedLapWallHits,
			session.lastCompletedLapInvalidated
		);
		if (events.bestGhostUpdated) {
			input.onBestGhostUpdated?.(
				events.completedLapTime,
				session.ghostRecorder.exportBestSamples()
			);
		}
		syncHudNow(0);
	} else if (events.completedSector !== null) {
		hud.applyStepEvents(events);
		sound?.playCue('sector');
	}
	if (events.sessionCompleted) {
		syncHudNow(0);
		input.onSessionFinish?.(buildSessionResultSummary(session));
	}
}
