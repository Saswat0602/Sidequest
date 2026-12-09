import type {
	OpponentDotSnapshot,
	SessionStepEvents,
	TelemetrySnapshot
} from '#lib/games/kerb-racing/game/session.js';
import type { StandingSummaryRow } from '#lib/games/kerb-racing/game/standings.js';
import type { SectorNumber } from '#lib/games/kerb-racing/game/timing.js';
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
	standings: readonly StandingSummaryRow[];
}

import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';

export interface GameCanvasControls {
	togglePause: () => void;
	restart: () => void;
	toggleMute: () => void;
	finishEarly: () => void;
	cycleCamera: () => void;
	setTouchInput: (touch: TouchInputOverride | null) => void;
	loadGhostSamples?: (samples: readonly GhostSample[]) => void;
	getRenderMetrics?: () => { drawCalls: number; geometries: number; textures: number } | null;
}

export function formatLapTime(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
		return '--:--.---';
	}
	const totalMs = Math.round(seconds * 1000);
	const mins = Math.floor(totalMs / 60_000);
	const secs = Math.floor((totalMs % 60_000) / 1000);
	const ms = totalMs % 1000;
	const mm = String(mins).padStart(2, '0');
	const ss = String(secs).padStart(2, '0');
	const mmm = String(ms).padStart(3, '0');
	return `${mm}:${ss}.${mmm}`;
}

export function formatDelta(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds)) {
		return '';
	}
	const sign = seconds >= 0 ? '+' : '-';
	return `${sign}${Math.abs(seconds).toFixed(2)}s`;
}

/**
 * Reactive Svelte 5 runes state bridge synced at HUD cadence from RaceSession.
 */
export class HudState {
	mode = $state<SessionMode>('race');
	speedKmh = $state(0);
	gear = $state(1);
	rpmNormalized = $state(0);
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
	cameraMode = $state<CameraMode>('chase');
	paused = $state(false);
	muted = $state(false);
	bannerText = $state<string | null>(null);
	bannerTone = $state<BannerTone>('sector');

	private bannerTimeoutSec = 0;

	syncFromTelemetry(snapshot: TelemetrySnapshot, frameDt: number): void {
		this.mode = snapshot.mode;
		this.speedKmh = snapshot.speedKmh;
		this.gear = snapshot.gear;
		this.rpmNormalized = snapshot.rpmNormalized;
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
		this.paused = snapshot.paused;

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
