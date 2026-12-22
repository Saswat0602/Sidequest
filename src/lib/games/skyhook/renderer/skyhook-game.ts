import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import {
	getSkyhookCourse,
	SKYHOOK_COURSES,
	type SkyhookCourseId,
	type SkyhookMedal
} from '#lib/games/skyhook/game/courses.js';
import type { SkyhookPhase } from '#lib/games/skyhook/game/rules.js';
import {
	createDefaultSkyhookSave,
	createSkyhookScoreSubmission,
	recordSkyhookCourseClear,
	skyhookSaveDescriptor
} from '#lib/games/skyhook/progression/save.js';
import type { SkyhookSaveData } from '#lib/games/skyhook/progression/types.js';
import { SkyhookPixiScene } from '#lib/games/skyhook/renderer/pixi-scene.js';
import {
	ensureRapier2dReady,
	type SkyhookPhysicsSnapshot,
	SkyhookRapierWorld,
	type SkyhookStepEvents
} from '#lib/games/skyhook/renderer/rapier-world.js';
import { SkyhookHudOverlay } from '#lib/games/skyhook/renderer/skyhook-hud.js';
import { loadAssetBatch } from '#lib/platform/assets/asset-loader.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';
import { createAccountStateController } from '#lib/platform/progression/game-storage.js';

export function createSkyhookGame(): PlayableGame {
	let destroyed = false;
	let phase: SkyhookPhase = 'menu';
	let save: SkyhookSaveData = createDefaultSkyhookSave();
	let world: SkyhookRapierWorld | null = null;
	let scene: SkyhookPixiScene | null = null;
	let hud: SkyhookHudOverlay | null = null;
	let stateController: ReturnType<typeof createAccountStateController<SkyhookSaveData>> | null =
		null;
	const accumulator = new FixedStepAccumulator();
	let rafId = 0;
	let lastHudSyncMs = 0;
	let lastTimeMs = 0;
	let hookHeld = false;
	let activeRunToken: string | null = null;
	let lastMedal: SkyhookMedal = 'none';
	let lastIsNewBest = false;
	let runTime = 0;
	let hitstopRemaining = 0;
	let activeAccount: string | null = null;
	let initAbort: AbortController | null = null;
	let cleanupListeners: (() => void) | null = null;
	let unregisterBridge: (() => void) | null = null;
	let notifyShell: (() => void) | null = null;

	const snapshot: SkyhookPhysicsSnapshot = {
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
		candidateAnchor: null,
		ropeLength: 0,
		bodyCount: 0
	};
	const events: SkyhookStepEvents = {
		latchedAnchorId: null,
		releasedHook: false,
		boosted: false,
		bounced: false,
		crashed: false,
		finished: false
	};

	function isNightTheme(): boolean {
		return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'night';
	}

	function shakeEnabled(): boolean {
		const reduced =
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		return platformPrefs.screenShake && !reduced;
	}

	function stopLoop(): void {
		if (rafId !== 0) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		scene?.setTickerActive(false);
		accumulator.reset();
	}

	function renderOverlay(): void {
		syncHud();
		hud?.renderPhase({
			phase,
			save,
			runTime,
			medal: lastMedal,
			isNewBest: lastIsNewBest,
			hookChains: snapshot.hookChains
		});
		notifyShell?.();
	}

	function syncHud(): void {
		hud?.updateStats(
			save.selectedCourseId,
			snapshot.elapsedSeconds,
			snapshot.speedMps,
			snapshot.hookChains
		);
	}

	function rebuildWorld(courseId: SkyhookCourseId): void {
		world?.dispose();
		const course = getSkyhookCourse(courseId);
		world = new SkyhookRapierWorld(course);
		scene?.setCourse(course);
		world.readSnapshot(snapshot);
		syncHud();
		scene?.render(snapshot, 1, 0, false);
	}

	function requestTokenForCourse(courseId: SkyhookCourseId): void {
		activeRunToken = null;
		if (!activeAccount || activeAccount !== authState.user?.id) return;
		const capturedAccount = activeAccount;
		void authState.requestRunToken('skyhook', courseId).then((token) => {
			if (
				!destroyed &&
				token &&
				activeAccount === capturedAccount &&
				authState.user?.id === capturedAccount
			) {
				activeRunToken = token;
			}
		});
	}

	function startCourse(courseId: SkyhookCourseId): void {
		if (scene?.isContextLost()) return;
		hookHeld = false;
		lastMedal = 'none';
		lastIsNewBest = false;
		runTime = 0;
		hitstopRemaining = 0;
		rebuildWorld(courseId);
		requestTokenForCourse(courseId);
		phase = 'playing';
		renderOverlay();
		if (!save.muted && !platformAudio.muted) {
			platformAudio.unlock();
			platformAudio.setSlowMo(false);
			void platformAudio.playBgm('skyhook', 'bgm_skyhook', 0.45);
			void platformAudio.playLoop('skyhook', 'wind_loop');
		}
		startLoop();
	}

	function finishRun(cleared: boolean): void {
		stopLoop();
		hookHeld = false;
		platformAudio.stopLoop('skyhook', 'wind_loop', 0.15);
		runTime = snapshot.elapsedSeconds;

		if (cleared) {
			const courseId = save.selectedCourseId;
			const outcome = recordSkyhookCourseClear(save, courseId, runTime);
			save = outcome.save;
			lastMedal = outcome.medal;
			lastIsNewBest = outcome.isNewBest;
			stateController?.save(save);
			void stateController?.sync();
			if (activeAccount && activeAccount === authState.user?.id) {
				const token = activeRunToken ?? undefined;
				activeRunToken = null;
				void authState.submitGameScore(
					'skyhook',
					createSkyhookScoreSubmission({
						courseId,
						timeSeconds: runTime,
						hookChains: snapshot.hookChains,
						runToken: token
					})
				);
			}
			if (!save.muted) platformAudio.play('skyhook', 'finish_portal');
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
		if (destroyed || phase !== 'playing' || !world || !scene || scene.isContextLost()) {
			rafId = 0;
			return;
		}
		const dt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
		lastTimeMs = nowMs;
		if (hitstopRemaining > 0) {
			hitstopRemaining = Math.max(0, hitstopRemaining - dt);
			scene.render(snapshot, 1, dt, shakeEnabled());
			rafId = requestAnimationFrame(runFrame);
			return;
		}

		const stepResult = accumulator.advance(dt, (fixedDt) => {
			if (phase !== 'playing' || !world) return;
			world.step(fixedDt, hookHeld, events);
			world.readSnapshot(snapshot);
			scene?.sampleTrail(snapshot.currX, snapshot.currY);
			if (events.latchedAnchorId) {
				if (!save.muted) platformAudio.play('skyhook', 'hook_latch');
				if (snapshot.activeAnchor)
					scene?.triggerBurst(snapshot.activeAnchor.x, snapshot.activeAnchor.y, 'latch');
			} else if (events.releasedHook && !save.muted) {
				platformAudio.play('skyhook', 'hook_release');
			}
			if (events.boosted) {
				if (!save.muted) platformAudio.play('skyhook', 'boost_ring');
				scene?.triggerBurst(snapshot.currX, snapshot.currY, 'boost');
				scene?.triggerShake(7, 0.14);
				hitstopRemaining = 0.025;
			}
			if (events.bounced) {
				if (!save.muted) platformAudio.play('skyhook', 'bounce_pad');
				scene?.triggerBurst(snapshot.currX, snapshot.currY, 'bounce');
			}
			if (events.finished || events.crashed) {
				finishRun(events.finished);
			}
		});

		if (phase === 'playing') {
			if (nowMs - lastHudSyncMs >= 48) {
				lastHudSyncMs = nowMs;
				syncHud();
			}
			scene.render(snapshot, stepResult.alpha, dt, shakeEnabled());
			rafId = requestAnimationFrame(runFrame);
		}
	}

	function startLoop(): void {
		if (destroyed || phase !== 'playing' || rafId !== 0 || scene?.isContextLost()) return;
		scene?.setTickerActive(true);
		lastTimeMs = performance.now();
		accumulator.reset();
		rafId = requestAnimationFrame(runFrame);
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
			notifyShell = ctx.notifyStateChange ?? null;
			initAbort = new AbortController();

			stateController = createAccountStateController(
				skyhookSaveDescriptor,
				activeAccount,
				() => (authState.user?.id ?? null) === activeAccount,
				{ online: () => authState.online }
			);
			save = stateController.load();
			save.muted = platformAudio.muted;
			void stateController.sync().then((merged) => {
				if (!destroyed && merged) {
					save = merged;
					renderOverlay();
				}
			});

			hud = new SkyhookHudOverlay(container, {
				onSelectCourse: (courseId) => {
					save = { ...save, selectedCourseId: courseId };
					stateController?.save(save);
					rebuildWorld(courseId);
					renderOverlay();
				},
				onStartPlay: () => startCourse(save.selectedCourseId),
				onResume: () => this.resume(),
				onRestart: () => this.restart(),
				onBackToMenu: () => {
					stopLoop();
					phase = 'menu';
					hookHeld = false;
					platformAudio.stopLoop('skyhook', 'wind_loop', 0.12);
					platformAudio.setSlowMo(false);
					rebuildWorld(save.selectedCourseId);
					renderOverlay();
				},
				onNextCourse: () => {
					const idx = SKYHOOK_COURSES.findIndex((c) => c.id === save.selectedCourseId);
					const next = SKYHOOK_COURSES[(idx + 1) % SKYHOOK_COURSES.length];
					save = { ...save, selectedCourseId: next.id };
					stateController?.save(save);
					startCourse(next.id);
				}
			});

			const nextScene = new SkyhookPixiScene();
			scene = nextScene;

			await loadAssetBatch(
				[
					{ id: 'rapier-wasm', weight: 4, load: () => ensureRapier2dReady() },
					{
						id: 'pixi-renderer',
						weight: 3,
						load: () =>
							nextScene.init(hud?.canvasSlot ?? container, isNightTheme(), {
								onRuntimeError: ctx.reportFailure,
								onContextLost: () => {
									this.pause();
									notifyShell?.();
								},
								onContextRestored: () => {
									nextScene.render(snapshot, 1, 0, false);
									notifyShell?.();
								}
							})
					},
					{ id: 'skyhook-audio', weight: 2, load: () => platformAudio.preloadForGame('skyhook') }
				],
				{ signal: initAbort.signal, onProgress }
			);

			if (destroyed) return;
			rebuildWorld(save.selectedCourseId);
			renderOverlay();

			ctx.registerMetricsProvider?.(() => scene?.getMetrics(snapshot.bodyCount) ?? null);
			unregisterBridge =
				ctx.registerShellBridge?.({
					canPause: () => !nextScene.isContextLost() && (phase === 'playing' || phase === 'paused'),
					isPaused: () => phase === 'paused',
					canRestart: () => !nextScene.isContextLost() && phase !== 'menu',
					isMuted: () => platformAudio.muted,
					onPauseToggle: () => (phase === 'playing' ? this.pause() : this.resume()),
					onRestart: () => this.restart(),
					onMuteToggle: () => {
						const next = !platformAudio.muted;
						platformAudio.setMuted(next);
						save = { ...save, muted: next };
						stateController?.save(save);
						notifyShell?.();
					}
				}) ?? null;

			cleanupListeners = hud.attachPlayListeners({
				isPlaying: () => phase === 'playing',
				setHook,
				onAutoPause: () => this.pause(),
				onThemeToggle: () => {
					scene?.setTheme(isNightTheme());
					if (phase !== 'playing') scene?.render(snapshot, 1, 0, false);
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
			platformAudio.stopLoop('skyhook', 'wind_loop', 0.12);
			scene?.render(snapshot, 1, 0, false);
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
			if (phase !== 'playing') scene?.render(snapshot, 1, 0, false);
		},
		destroy() {
			destroyed = true;
			initAbort?.abort();
			initAbort = null;
			stopLoop();
			hookHeld = false;
			cleanupListeners?.();
			cleanupListeners = null;
			unregisterBridge?.();
			unregisterBridge = null;
			notifyShell = null;
			platformAudio.stopLoop('skyhook', 'wind_loop', 0.1);
			platformAudio.stopBgm(0.15);
			world?.dispose();
			world = null;
			scene?.destroy();
			scene = null;
			hud?.destroy();
			hud = null;
		}
	};
}
