import {
	getSkyhookCourse,
	type SkyhookCourseId,
	type SkyhookMedal
} from '#lib/games/skyhook/game/courses.js';
import type { SkyhookPhase } from '#lib/games/skyhook/game/rules.js';
import type { SkyhookGhostController } from '#lib/games/skyhook/progression/ghost.js';
import {
	createSkyhookScoreSubmission,
	recordSkyhookCourseClear,
	skyhookSaveDescriptor
} from '#lib/games/skyhook/progression/save.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import { createAccountStateController } from '#lib/platform/progression/game-storage.js';
import type { SkyhookSaveData } from '#lib/games/skyhook/progression/types.js';
import type { SkyhookPixiScene } from '#lib/games/skyhook/renderer/pixi-scene.js';
import {
	ensureRapier2dReady,
	type SkyhookPhysicsSnapshot,
	type SkyhookStepEvents
} from '#lib/games/skyhook/renderer/rapier-world.js';
import { loadAssetBatch } from '#lib/platform/assets/asset-loader.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { GameShellContext } from '#lib/platform/engine/types.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';
import type { createRankedRun } from '#lib/platform/progression/ranked-run.js';

export function startSkyhookPlayAudio(muted: boolean): void {
	if (muted || platformAudio.muted) return;
	platformAudio.unlock();
	platformAudio.setSlowMo(false);
	void platformAudio.preloadLaterSfx('skyhook');
	void platformAudio.playBgm('skyhook', 'bgm_skyhook', 0.45);
	void platformAudio.playLoop('skyhook', 'wind_loop');
}

export function stopSkyhookPlayAudio(fadeSec = 0.12, stopBgm = false): void {
	platformAudio.stopLoop('skyhook', 'wind_loop', fadeSec);
	if (stopBgm) platformAudio.stopBgm(fadeSec);
}

export function createSkyhookSnapshot(): SkyhookPhysicsSnapshot {
	return {
		prevX: 0,
		prevY: 0,
		currX: 0,
		currY: 0,
		vx: 0,
		vy: 0,
		speedMps: 0,
		elapsedSeconds: 0,
		hookChains: 0,
		activeAnchor: null,
		activeAnchorIndex: -1,
		candidateAnchor: null,
		ropeLength: 0,
		bodyCount: 0,
		inUpdraft: false,
		gravityScale: 1,
		relicMask: 0,
		anchorTimers: new Float64Array(0),
		anchorBroken: new Uint8Array(0)
	};
}

export function createSkyhookStepEvents(): SkyhookStepEvents {
	return {
		latchedAnchorId: null,
		releasedHook: false,
		boosted: false,
		bounced: false,
		inUpdraft: false,
		anchorBroke: false,
		relicCollected: false,
		crashed: false,
		finished: false
	};
}

export function isSkyhookNightTheme(): boolean {
	return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'night';
}

export function createSkyhookShakeWatcher(): {
	readonly isEnabled: () => boolean;
	readonly dispose: () => void;
} {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
		return { isEnabled: () => platformPrefs.screenShake, dispose: () => {} };
	}
	const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
	let reduced = mql.matches;
	const onChange = (e: MediaQueryListEvent): void => {
		reduced = e.matches;
	};
	mql.addEventListener?.('change', onChange);
	return {
		isEnabled: () => platformPrefs.screenShake && !reduced,
		dispose: () => mql.removeEventListener?.('change', onChange)
	};
}

export function handleSkyhookStepFeedback(
	events: SkyhookStepEvents,
	snapshot: SkyhookPhysicsSnapshot,
	scene: SkyhookPixiScene | null,
	muted: boolean
): number {
	if (events.latchedAnchorId) {
		if (!muted) platformAudio.play('skyhook', 'hook_latch');
		if (snapshot.activeAnchor) {
			scene?.triggerBurst(snapshot.activeAnchor.x, snapshot.activeAnchor.y, 'latch');
		}
	} else if (events.releasedHook && !muted) {
		platformAudio.play('skyhook', 'hook_release');
	}
	if (events.anchorBroke) {
		if (!muted) platformAudio.play('skyhook', 'hook_release');
		scene?.triggerShake(4, 0.1);
	}
	let hitstop = 0;
	if (events.boosted) {
		if (!muted) platformAudio.play('skyhook', 'boost_ring');
		scene?.triggerBurst(snapshot.currX, snapshot.currY, 'boost');
		scene?.triggerShake(7, 0.14);
		hitstop = 0.025;
	}
	if (events.bounced) {
		if (!muted) platformAudio.play('skyhook', 'bounce_pad');
		scene?.triggerBurst(snapshot.currX, snapshot.currY, 'bounce');
	}
	if (events.relicCollected) {
		if (!muted && !platformAudio.play('shared', 'star_1')) {
			platformAudio.play('skyhook', 'boost_ring');
		}
		scene?.triggerBurst(snapshot.currX, snapshot.currY, 'boost');
	}
	return hitstop;
}

export function recordSkyhookClearedRun(opts: {
	readonly save: SkyhookSaveData;
	readonly courseId: SkyhookCourseId;
	readonly runTime: number;
	readonly snapshot: SkyhookPhysicsSnapshot;
	readonly saveState: (next: SkyhookSaveData) => void;
	readonly syncState: () => Promise<unknown> | undefined;
	readonly ghost: SkyhookGhostController | null;
	readonly ranked: ReturnType<typeof createRankedRun> | undefined;
}): { readonly save: SkyhookSaveData; readonly medal: SkyhookMedal; readonly isNewBest: boolean } {
	const outcome = recordSkyhookCourseClear(
		opts.save,
		opts.courseId,
		opts.runTime,
		opts.snapshot.relicMask
	);
	opts.saveState(outcome.save);
	void opts.syncState();
	void opts.ghost?.finishRunAndMaybeSave(
		getSkyhookCourse(opts.courseId),
		opts.runTime,
		opts.snapshot.currX,
		opts.snapshot.currY
	);
	void opts.ranked?.finish(
		createSkyhookScoreSubmission({
			courseId: opts.courseId,
			timeSeconds: opts.runTime,
			hookChains: opts.snapshot.hookChains
		})
	);
	if (!outcome.save.muted) platformAudio.play('skyhook', 'finish_portal');
	return outcome;
}

export async function loadSkyhookRuntimeAssets(opts: {
	readonly scene: SkyhookPixiScene;
	readonly target: HTMLElement;
	readonly signal: AbortSignal;
	readonly onProgress?: (pct: number) => void;
	readonly onRuntimeError?: (err: unknown) => void;
	readonly onContextLost: () => void;
	readonly onContextRestored: () => void;
}): Promise<void> {
	await loadAssetBatch(
		[
			{ id: 'rapier-wasm', weight: 4, load: () => ensureRapier2dReady() },
			{
				id: 'pixi-renderer',
				weight: 3,
				load: () =>
					opts.scene.init(opts.target, isSkyhookNightTheme(), {
						onRuntimeError: opts.onRuntimeError,
						onContextLost: opts.onContextLost,
						onContextRestored: opts.onContextRestored
					})
			}
		],
		{ signal: opts.signal, onProgress: opts.onProgress }
	);
}

export function createSkyhookStateController(activeAccount: string | null) {
	return createAccountStateController(
		skyhookSaveDescriptor,
		activeAccount,
		() => (authState.user?.id ?? null) === activeAccount,
		{ online: () => authState.online }
	);
}

export function bindSkyhookShellBridge(
	ctx: GameShellContext,
	scene: SkyhookPixiScene,
	opts: {
		readonly getPhase: () => SkyhookPhase;
		readonly pause: () => void;
		readonly resume: () => void;
		readonly restart: () => void;
		readonly onMuteChange: (muted: boolean) => void;
	}
): (() => void) | null {
	return (
		ctx.registerShellBridge?.({
			canPause: () =>
				!scene.isContextLost() && (opts.getPhase() === 'playing' || opts.getPhase() === 'paused'),
			isPaused: () => opts.getPhase() === 'paused',
			canRestart: () => !scene.isContextLost() && opts.getPhase() !== 'menu',
			isMuted: () => platformAudio.muted,
			onPauseToggle: () => (opts.getPhase() === 'playing' ? opts.pause() : opts.resume()),
			onRestart: () => opts.restart(),
			onMuteToggle: () => {
				const next = !platformAudio.muted;
				platformAudio.setMuted(next);
				opts.onMuteChange(next);
			}
		}) ?? null
	);
}
