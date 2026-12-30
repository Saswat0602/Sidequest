import type {
	OpponentDotSnapshot,
	SessionStepEvents,
	TelemetrySnapshot
} from '#lib/games/kerb-racing/game/session.js';
import type { StandingSummaryRow } from '#lib/games/kerb-racing/game/standings.js';
import {
	formatDelta,
	formatLapTime,
	type SectorNumber
} from '#lib/games/kerb-racing/game/timing.js';
import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';
import type { SessionMode } from '#lib/games/kerb-racing/progression/types.js';
import type { CameraMode } from '#lib/games/kerb-racing/renderer/camera.js';
import type { SurfaceType } from '#lib/games/kerb-racing/track/types.js';
import type { TouchInputOverride } from '#lib/platform/input/types.js';

export type BannerTone = 'sector' | 'best' | 'lap';

export type AppPhase = 'menu' | 'select' | 'racing' | 'paused' | 'results';

export interface SessionResultSummary {
	trackId: string;
	mode: SessionMode;
	lapTimes: readonly number[];
	bestLapSeconds: number | null;
	totalTimeSeconds: number;
	playerPosition: number;
	gridCount: number;
	targetLaps?: number;
	wallHits?: number;
	dnf?: boolean;
	standings: readonly StandingSummaryRow[];
}

import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';

export interface GameCanvasControls {
	isContextLost: () => boolean;
	togglePause: () => void;
	restart: () => void;
	toggleMute: () => void;
	finishEarly: () => void;
	cycleCamera: () => void;
	setTouchInput: (touch: TouchInputOverride | null) => void;
	resetCar?: () => void;
	shiftUp?: () => void;
	shiftDown?: () => void;
	setRewindHeld?: (held: boolean) => void;
	loadGhostSamples?: (samples: readonly GhostSample[]) => void;
	getRenderMetrics?: () => { drawCalls: number; geometries: number; textures: number } | null;
}

export { formatDelta, formatLapTime };

/**
 * Reactive Svelte 5 runes state bridge synced at HUD cadence from RaceSession.
 */
export class HudState {
	mode = $state<SessionMode>('race');
	speedKmh = $state(0);
	gear = $state(1);
	rpmNormalized = $state(0);
	throttle = $state(0);
	brake = $state(0);
	steer = $state(0);
	maxSteer = $state<number>(VEHICLE_CONSTANTS.maxSteerLowSpeed);
	tyreSlip = $state(0);
	tyreHeat = $state(0.15);
	drsActive = $state(false);
	shiftLight = $state(false);
	surface = $state<SurfaceType>('asphalt');
	onKerb = $state(false);
	slipstreaming = $state(false);
	lap = $state(1);
	targetLaps = $state(3);
	completedLapsCount = $state(0);
	currentLapTime = $state(0);
	bestLapTime = $state<number | null>(null);
	lastLapTime = $state<number | null>(null);
	liveDelta = $state<number | null>(null);
	currentSector = $state<SectorNumber>(1);
	currentSectorSplits = $state<readonly [number | null, number | null, number | null]>([
		null,
		null,
		null
	]);
	lastSectorSplits = $state<readonly [number | null, number | null, number | null]>([
		null,
		null,
		null
	]);
	bestSectorSplits = $state<readonly [number | null, number | null, number | null]>([
		null,
		null,
		null
	]);
	playerX = $state(0);
	playerZ = $state(0);
	position = $state(1);
	gridCount = $state(1);
	gapToLeaderSeconds = $state(0);
	countdownActive = $state(false);
	lightsLit = $state(0);
	lightsOutActive = $state(false);
	launchRpmNormalized = $state(0.15);
	opponentDots = $state<OpponentDotSnapshot[]>([]);
	ghostActive = $state(false);
	rewinding = $state(false);
	rewindFillRatio = $state(0);
	wrongWay = $state(false);
	lapInvalidated = $state(false);
	cameraMode = $state<CameraMode>('chase');
	paused = $state(false);
	muted = $state(false);
	dnfCountdownSeconds = $state<number | null>(null);
	playerDnf = $state(false);
	bannerText = $state<string | null>(null);
	bannerTone = $state<BannerTone>('sector');

	private bannerTimeoutSec = 0;

	syncFromTelemetry(snapshot: TelemetrySnapshot, frameDt: number): void {
		this.mode = snapshot.mode;
		this.speedKmh = snapshot.speedKmh;
		this.gear = snapshot.gear;
		this.rpmNormalized = snapshot.rpmNormalized;
		this.throttle = snapshot.throttle;
		this.brake = snapshot.brake;
		this.steer = snapshot.steer;
		this.maxSteer = snapshot.maxSteer;
		this.tyreSlip = snapshot.tyreSlip;
		this.tyreHeat = snapshot.tyreHeat;
		this.drsActive = snapshot.drsActive;
		this.shiftLight = snapshot.shiftLight;
		this.surface = snapshot.surface;
		this.onKerb = snapshot.onKerb;
		this.slipstreaming = snapshot.slipstreaming;
		this.lap = snapshot.lap;
		this.targetLaps = snapshot.targetLaps;
		this.completedLapsCount = snapshot.completedLapsCount;
		this.currentLapTime = snapshot.currentLapTime;
		this.bestLapTime = snapshot.bestLapTime;
		this.lastLapTime = snapshot.lastLapTime;
		this.liveDelta = snapshot.liveDelta;
		this.currentSector = snapshot.currentSector;
		this.currentSectorSplits = [
			snapshot.currentSectorSplits[0],
			snapshot.currentSectorSplits[1],
			snapshot.currentSectorSplits[2]
		];
		this.lastSectorSplits = [
			snapshot.lastSectorSplits[0],
			snapshot.lastSectorSplits[1],
			snapshot.lastSectorSplits[2]
		];
		this.bestSectorSplits = [
			snapshot.bestSectorSplits[0],
			snapshot.bestSectorSplits[1],
			snapshot.bestSectorSplits[2]
		];
		this.playerX = snapshot.playerX;
		this.playerZ = snapshot.playerZ;
		this.position = snapshot.position;
		this.gridCount = snapshot.gridCount;
		this.gapToLeaderSeconds = snapshot.gapToLeaderSeconds;
		this.countdownActive = snapshot.countdownActive;
		this.lightsLit = snapshot.lightsLit;
		this.lightsOutActive = snapshot.lightsOutActive;
		this.launchRpmNormalized = snapshot.launchRpmNormalized;
		this.opponentDots = snapshot.opponentDots.slice(0, snapshot.opponentCount);
		this.ghostActive = snapshot.ghostActive;
		this.rewinding = snapshot.rewinding;
		this.rewindFillRatio = snapshot.rewindFillRatio;
		this.wrongWay = snapshot.wrongWay;
		this.lapInvalidated = snapshot.lapInvalidated;
		this.paused = snapshot.paused;
		this.dnfCountdownSeconds = snapshot.dnfCountdownSeconds;
		this.playerDnf = snapshot.playerDnf;

		if (this.bannerTimeoutSec > 0) {
			this.bannerTimeoutSec -= frameDt;
			if (this.bannerTimeoutSec <= 0) {
				this.bannerText = null;
			}
		}
	}

	applyStepEvents(events: SessionStepEvents): void {
		if (events.launchRating) {
			if (events.launchRating === 'perfect') {
				this.bannerText = 'PERFECT LAUNCH';
				this.bannerTone = 'best';
				this.bannerTimeoutSec = 1.6;
				return;
			}
			if (events.launchRating === 'good') {
				this.bannerText = 'GOOD LAUNCH';
				this.bannerTone = 'lap';
				this.bannerTimeoutSec = 1.4;
				return;
			}
			if (events.launchRating === 'wheelspin') {
				this.bannerText = 'WHEELSPIN START';
				this.bannerTone = 'sector';
				this.bannerTimeoutSec = 1.4;
				return;
			}
		}

		if (events.completedLapTime !== null) {
			const formatted = formatLapTime(events.completedLapTime);
			this.bannerText = events.isNewBestLap
				? `NEW BEST LAP · ${formatted}`
				: `LAP COMPLETE · ${formatted}`;
			this.bannerTone = events.isNewBestLap ? 'best' : 'lap';
			this.bannerTimeoutSec = 3.0;
			return;
		}

		if (events.completedSector !== null && events.completedSectorTime !== null) {
			this.bannerText = `SECTOR ${events.completedSector} · ${events.completedSectorTime.toFixed(2)}s`;
			this.bannerTone = 'sector';
			this.bannerTimeoutSec = 2.0;
		}
	}

	clearBanner(): void {
		this.bannerText = null;
		this.bannerTimeoutSec = 0;
	}
}
