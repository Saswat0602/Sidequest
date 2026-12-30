import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import {
	getSkyhookCourse,
	SKYHOOK_COURSES,
	type SkyhookCourseId,
	type SkyhookMedal
} from '#lib/games/skyhook/game/courses.js';
import type { SkyhookPhase } from '#lib/games/skyhook/game/rules.js';
import {
	SkyhookGhostController,
	type SkyhookGhostPose
} from '#lib/games/skyhook/progression/ghost.js';
import { createDefaultSkyhookSave } from '#lib/games/skyhook/progression/save.js';
import type { SkyhookSaveData } from '#lib/games/skyhook/progression/types.js';
import { SkyhookPixiScene } from '#lib/games/skyhook/renderer/pixi-scene.js';
import { SkyhookRapierWorld } from '#lib/games/skyhook/renderer/rapier-world.js';
import { SkyhookHudOverlay } from '#lib/games/skyhook/renderer/skyhook-hud.js';
import {
	bindSkyhookShellBridge,
	createSkyhookShakeWatcher,
	createSkyhookSnapshot,
	createSkyhookStateController,
	createSkyhookStepEvents,
	handleSkyhookStepFeedback,
	isSkyhookNightTheme,
	loadSkyhookRuntimeAssets,
	recordSkyhookClearedRun,
	startSkyhookPlayAudio,
	stopSkyhookPlayAudio
} from '#lib/games/skyhook/renderer/skyhook-runtime.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FIXED_DT, FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';

export function createSkyhookGame(): PlayableGame {
	let destroyed = false;
	let phase: SkyhookPhase = 'menu';
	let save: SkyhookSaveData = createDefaultSkyhookSave();
	let world: SkyhookRapierWorld | null = null;
	let scene: SkyhookPixiScene | null = null;
	let hud: SkyhookHudOverlay | null = null;
	let ghost: SkyhookGhostController | null = null;
	let stateController: ReturnType<typeof createSkyhookStateController> | null = null;
	const accumulator = new FixedStepAccumulator();
	let rafId = 0;
	let lastHudSyncMs = 0;
	let lastTimeMs = 0;
	let splitBannerUntilMs = 0;
	let hookHeld = false;
	let ranked: ReturnType<typeof createRankedRun> | undefined;
	let lastMedal: SkyhookMedal = 'none';
	let lastIsNewBest = false;
	let runTime = 0;
	let hitstopRemaining = 0;
	let activeAccount: string | null = null;
	let initAbort: AbortController | null = null;
	let cleanupListeners: (() => void) | null = null;
	let unregisterBridge: (() => void) | null = null;
	let shakeWatcher: ReturnType<typeof createSkyhookShakeWatcher> | null = null;
	let notifyShell: (() => void) | null = null;

	const ghostPose: SkyhookGhostPose = { visible: false, x: 0, y: 0 };
	const snapshot = createSkyhookSnapshot();
	const events = createSkyhookStepEvents();

	function stopLoop(): void {
		if (rafId !== 0) {
			cancelAnimationFrame(rafId);
			retireGameFrame(rafId);
			rafId = 0;
		}
		scene?.setTickerActive(false);
		accumulator.reset();
	}

	function syncHud(): void {
		hud?.updateStats(
			save.selectedCourseId,
			snapshot.elapsedSeconds,
			snapshot.speedMps,
			snapshot.hookChains,
			snapshot.relicMask
		);
	}

	function renderOverlay(): void {
		syncHud();
		hud?.renderPhase({
			phase,
			save,
			runTime,
			medal: lastMedal,
			isNewBest: lastIsNewBest,
			hookChains: snapshot.hookChains,
			relicMask: snapshot.relicMask
		});
		notifyShell?.();
	}

	function rebuildWorld(courseId: SkyhookCourseId, reloadGhost = false): void {
		world?.dispose();
		const course = getSkyhookCourse(courseId);
		world = new SkyhookRapierWorld(course);
		scene?.setCourse(course);
		world.readSnapshot(snapshot);
		ghostPose.visible = false;
		if (reloadGhost) void ghost?.loadCourseGhost(course);
		syncHud();
		scene?.render(snapshot, 1, 0, false, ghostPose);
	}

	function startCourse(courseId: SkyhookCourseId, reloadGhost = false): void {
		if (scene?.isContextLost()) return;
		hookHeld = false;
		lastMedal = 'none';
		lastIsNewBest = false;
		runTime = 0;
		hitstopRemaining = 0;
		splitBannerUntilMs = 0;
		hud?.clearSplitDelta();
		rebuildWorld(courseId, reloadGhost);
		ghost?.startRun(getSkyhookCourse(courseId));
		ranked?.start(courseId);
		phase = 'playing';
		renderOverlay();
		startSkyhookPlayAudio(save.muted);
		startLoop();
	}

	function finishRun(cleared: boolean): void {
		stopLoop();
		hookHeld = false;
		splitBannerUntilMs = 0;
		hud?.clearSplitDelta();
		ghostPose.visible = false;
		stopSkyhookPlayAudio(0.15);
		runTime = snapshot.elapsedSeconds;

		if (cleared) {
			const outcome = recordSkyhookClearedRun({
				save,
				courseId: save.selectedCourseId,
				runTime,
				snapshot,
				saveState: (next) => stateController?.save(next),
				syncState: () => stateController?.sync(),
				ghost,
				ranked
			});
			save = outcome.save;
			lastMedal = outcome.medal;
			lastIsNewBest = outcome.isNewBest;
			phase = 'cleared';
		} else {
			if (!save.muted) platformAudio.play('skyhook', 'hazard_zap');
			scene?.triggerBurst(snapshot.currX, snapshot.currY, 'crash');
			scene?.triggerShake(12, 0.2);
			phase = 'crashed';
		}
		renderOverlay();
	}

	let runFrame: FrameRequestCallback = frame;

	function frame(nowMs: number): void {
		retireGameFrame(rafId);
		if (destroyed || phase !== 'playing' || !world || !scene || scene.isContextLost()) {
			rafId = 0;
			return;
		}
		const dt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
		lastTimeMs = nowMs;
		if (hitstopRemaining > 0) {
			hitstopRemaining = Math.max(0, hitstopRemaining - dt);
			scene.render(snapshot, 1, dt, shakeWatcher?.isEnabled() ?? false, ghostPose);
			rafId = requestGameFrame(runFrame);
			return;
		}

		const stepResult = accumulator.advance(dt, (fixedDt) => {
			if (phase !== 'playing' || !world) return;
			const prevElapsed = snapshot.elapsedSeconds;
			world.step(fixedDt, hookHeld, events);
			world.readSnapshot(snapshot);
			scene?.sampleTrail(snapshot.currX, snapshot.currY);
			const split = ghost?.recordStep(
				prevElapsed,
				snapshot.elapsedSeconds,
				snapshot.prevX,
				snapshot.currX,
				snapshot.currY
			);
			if (split) {
				splitBannerUntilMs = nowMs + 2500;
				hud?.showSplitDelta(split.splitIndex, split.splitTimeSeconds, split.deltaSeconds);
			}
			const nextHitstop = handleSkyhookStepFeedback(events, snapshot, scene, save.muted);
			if (nextHitstop > 0) hitstopRemaining = nextHitstop;
			if (events.finished || events.crashed) {
				finishRun(events.finished);
			}
		});

		if (phase === 'playing') {
			if (splitBannerUntilMs > 0 && nowMs >= splitBannerUntilMs) {
				splitBannerUntilMs = 0;
				hud?.clearSplitDelta();
			}
			if (nowMs - lastHudSyncMs >= 48) {
				lastHudSyncMs = nowMs;
				syncHud();
			}
			ghost?.samplePose(snapshot.elapsedSeconds + stepResult.alpha * FIXED_DT, ghostPose);
			scene.render(snapshot, stepResult.alpha, dt, shakeWatcher?.isEnabled() ?? false, ghostPose);
			rafId = requestGameFrame(runFrame);
		}
	}

	function startLoop(): void {
		if (destroyed || phase !== 'playing' || rafId !== 0 || scene?.isContextLost()) return;
		scene?.setTickerActive(true);
		lastTimeMs = performance.now();
		accumulator.reset();
		rafId = requestGameFrame(runFrame);
	}

	function setHook(held: boolean): void {
		if (phase !== 'playing') return;
		if (held && !hookHeld && !save.muted) {
			platformAudio.unlock();
			platformAudio.play('skyhook', 'hook_fire');
		}
		hookHeld = held;
	}

	return {
		slug: 'skyhook',
		async init(container: HTMLElement, ctx: GameShellContext, onProgress?: (pct: number) => void) {
			runFrame = guardGameCallback(frame, ctx.reportFailure);
			destroyed = false;
			activeAccount = ctx.owner;
			ranked = createRankedRun('skyhook', activeAccount, authState);
			ghost = new SkyhookGhostController(activeAccount, {
				getCurrentUserId: () => authState.user?.id ?? null,
				isGuestActive: () => authState.guestActive
			});
			shakeWatcher = createSkyhookShakeWatcher();
			notifyShell = ctx.notifyStateChange ?? null;
			initAbort = new AbortController();

			stateController = createSkyhookStateController(activeAccount);
			save = stateController.load();
			save.muted = platformAudio.muted;
			void stateController.sync().then((merged) => {
				if (!destroyed && merged) {
					const courseChanged = merged.selectedCourseId !== save.selectedCourseId;
					save = merged;
					if (phase === 'menu' && courseChanged) rebuildWorld(save.selectedCourseId, true);
					renderOverlay();
				}
			});

			hud = new SkyhookHudOverlay(container, {
				onSelectCourse: (courseId) => {
					save = { ...save, selectedCourseId: courseId };
					stateController?.save(save);
					rebuildWorld(courseId, true);
					renderOverlay();
				},
				onStartPlay: () => startCourse(save.selectedCourseId),
				onResume: () => this.resume(),
				onRestart: () => this.restart(),
				onBackToMenu: () => {
					stopLoop();
					phase = 'menu';
					hookHeld = false;
					splitBannerUntilMs = 0;
					hud?.clearSplitDelta();
					stopSkyhookPlayAudio(0.12);
					platformAudio.setSlowMo(false);
					rebuildWorld(save.selectedCourseId);
					renderOverlay();
				},
				onNextCourse: () => {
					const idx = SKYHOOK_COURSES.findIndex((c) => c.id === save.selectedCourseId);
					const next = SKYHOOK_COURSES[(idx + 1) % SKYHOOK_COURSES.length];
					save = { ...save, selectedCourseId: next.id };
					stateController?.save(save);
					startCourse(next.id, true);
				}
			});

			const nextScene = new SkyhookPixiScene();
			scene = nextScene;

			await loadSkyhookRuntimeAssets({
				scene: nextScene,
				target: hud?.canvasSlot ?? container,
				signal: initAbort.signal,
				onProgress,
				onRuntimeError: ctx.reportFailure,
				onContextLost: () => {
					this.pause();
					notifyShell?.();
				},
				onContextRestored: () => {
					nextScene.render(snapshot, 1, 0, false, ghostPose);
					notifyShell?.();
				}
			});

			if (destroyed) return;
			rebuildWorld(save.selectedCourseId, true);
			renderOverlay();
			unregisterBridge = bindSkyhookShellBridge(ctx, nextScene, {
				getPhase: () => phase,
				pause: () => this.pause(),
				resume: () => this.resume(),
				restart: () => this.restart(),
				onMuteChange: (next) => {
					save = { ...save, muted: next };
					stateController?.save(save);
					notifyShell?.();
				}
			});

			cleanupListeners = hud.attachPlayListeners({
				isPlaying: () => phase === 'playing',
				setHook,
				onAutoPause: () => this.pause(),
				onThemeToggle: () => {
					scene?.setTheme(isSkyhookNightTheme());
					if (phase !== 'playing') scene?.render(snapshot, 1, 0, false, ghostPose);
				}
			});
		},
		start() {
			if (!destroyed) renderOverlay();
		},
		pause() {
			if (phase !== 'playing') return;
			phase = 'paused';
			hookHeld = false;
			stopLoop();
			platformAudio.setSlowMo(true);
			stopSkyhookPlayAudio(0.12);
			scene?.render(snapshot, 1, 0, false, ghostPose);
			renderOverlay();
		},
		resume() {
			if (phase !== 'paused' || scene?.isContextLost()) return;
			phase = 'playing';
			platformAudio.setSlowMo(false);
			if (!save.muted && !platformAudio.muted) {
				void platformAudio.playLoop('skyhook', 'wind_loop');
			}
			renderOverlay();
			startLoop();
		},
		restart() {
			startCourse(save.selectedCourseId);
		},
		resize(width: number, height: number) {
			scene?.resize(width, height);
			if (phase !== 'playing') scene?.render(snapshot, 1, 0, false, ghostPose);
		},
		destroy() {
			destroyed = true;
			ranked?.dispose();
			ghost?.dispose();
			ghost = null;
			initAbort?.abort();
			initAbort = null;
			stopLoop();
			hookHeld = false;
			cleanupListeners?.();
			cleanupListeners = null;
			unregisterBridge?.();
			unregisterBridge = null;
			shakeWatcher?.dispose();
			shakeWatcher = null;
			notifyShell = null;
			stopSkyhookPlayAudio(0.1, true);
			world?.dispose();
			world = null;
			scene?.destroy();
			scene = null;
			hud?.destroy();
			hud = null;
		}
	};
}
