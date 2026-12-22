import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { computeDailyChallengeSeed } from '#lib/games/nebula-dash/game/engine-spawn.js';
import type {
	DifficultyId,
	ModuleId,
	ShipClassId,
	ShopUpgradeId
} from '#lib/games/nebula-dash/game/types.js';
import {
	createDefaultNebulaSave,
	createNebulaScoreSubmission,
	nebulaSaveDescriptor,
	recordNebulaRun
} from '#lib/games/nebula-dash/progression/save.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import { NebulaAudioDirector } from '#lib/games/nebula-dash/renderer/nebula-audio.js';
import { NebulaHud } from '#lib/games/nebula-dash/renderer/nebula-hud.js';
import { NebulaInputController } from '#lib/games/nebula-dash/renderer/nebula-input.js';
import { NebulaTouchControls } from '#lib/games/nebula-dash/renderer/nebula-touch.js';
import { NebulaPixiScene } from '#lib/games/nebula-dash/renderer/pixi-scene.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';
import { createAccountStateController } from '#lib/platform/progression/game-storage.js';

function isNightTheme(): boolean {
	return typeof document !== 'undefined' && document.documentElement.dataset.theme !== 'day';
}

function allowScreenShake(): boolean {
	const reduced =
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	return platformPrefs.screenShake && !reduced;
}

export function createNebulaDashGame(): PlayableGame {
	let destroyed = false;
	const sim = new NebulaSimulation();
	const audio = new NebulaAudioDirector();
	const accumulator = new FixedStepAccumulator();

	let save: NebulaSaveData = createDefaultNebulaSave();
	let scene: NebulaPixiScene | null = null;
	let hud: NebulaHud | null = null;
	let touch: NebulaTouchControls | null = null;
	let input: NebulaInputController | null = null;
	let stateController: ReturnType<typeof createAccountStateController<NebulaSaveData>> | null =
		null;

	let rafId = 0;
	let lastTimeMs = 0;
	let hitstopRemaining = 0;
	let lastHudSyncMs = 0;
	let runReported = false;
	let activeAccount: string | null = null;
	let activeRunToken: string | null = null;
	let notifyShell: (() => void) | null = null;
	let unregisterBridge: (() => void) | null = null;
	let themeObserver: MutationObserver | null = null;
	let cleanupListeners: (() => void) | null = null;

	const isRunningPhase = (): boolean => sim.phase === 'playing' || sim.phase === 'warping';

	function stopLoop(): void {
		if (rafId !== 0) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		scene?.setTickerActive(false);
		accumulator.reset();
	}

	function syncHud(force = false): void {
		if (!hud) return;
		const now = performance.now();
		if (!force && now - lastHudSyncMs < 48) return;
		lastHudSyncMs = now;
		const summary = sim.getSummary();
		hud.sync(sim.phase, summary, sim.player, save);
		touch?.sync(sim.phase, summary);
		if (force) notifyShell?.();
	}

	function requestToken(difficulty: DifficultyId): void {
		activeRunToken = null;
		if (!activeAccount || activeAccount !== authState.user?.id) return;
		const captured = activeAccount;
		void authState.requestRunToken('nebula-dash', difficulty).then((token) => {
			if (!destroyed && token && activeAccount === captured && authState.user?.id === captured) {
				activeRunToken = token;
			}
		});
	}

	function persistRunOutcome(isVictory: boolean): void {
		if (runReported) return;
		runReported = true;
		const summary = sim.getSummary();
		const report = {
			difficulty: summary.difficulty,
			startShip: summary.startShip,
			score: summary.score,
			sectorReached: summary.sectorNum,
			kills: summary.kills,
			elitesDestroyed: summary.elitesDestroyed,
			bossesDefeated: summary.bossesDefeated,
			maxCombo: summary.maxCombo,
			durationMs: summary.elapsedMs,
			victory: isVictory
		};
		const outcome = recordNebulaRun(save, report);
		save = outcome.save;
		stateController?.save(save);
		void stateController?.sync();

		if (summary.score > 0 && activeAccount && activeAccount === authState.user?.id) {
			const token = activeRunToken ?? undefined;
			activeRunToken = null;
			void authState.submitGameScore('nebula-dash', createNebulaScoreSubmission(report, token));
		}
	}

	function startSortie(difficulty: DifficultyId, ship: ShipClassId, dailyMode = false): void {
		if (scene?.isContextLost()) return;
		runReported = false;
		hitstopRemaining = 0;
		input?.resetPressedKeys();
		save = { ...save, selectedDifficulty: difficulty, selectedShipId: ship };
		stateController?.save(save);
		sim.autoFire = save.autoFire;
		const seed = dailyMode ? computeDailyChallengeSeed() : Date.now() & 0x7fffffff;
		sim.startRun(difficulty, ship, seed, dailyMode);
		requestToken(difficulty);
		audio.playUi('difficulty_select', save.muted);
		audio.syncMusicAndAmbience(sim, save.muted);
		scene?.render(sim, 1, 0);
		syncHud(true);
		startLoop();
	}

	function pauseGame(playCue = true): void {
		if (!isRunningPhase()) return;
		sim.setPaused(true);
		input?.resetPressedKeys();
		stopLoop();
		if (playCue) audio.playUi('game_pause', save.muted);
		syncHud(true);
	}

	function resumeGame(): void {
		if (sim.phase !== 'paused' || scene?.isContextLost()) return;
		sim.setPaused(false);
		input?.resetPressedKeys();
		audio.playUi('game_resume', save.muted);
		audio.syncMusicAndAmbience(sim, save.muted);
		syncHud(true);
		startLoop();
	}

	function returnToMenu(): void {
		input?.resetPressedKeys();
		stopLoop();
		sim.returnToMenu();
		if (!scene?.isContextLost()) audio.syncMusicAndAmbience(sim, save.muted);
		scene?.render(sim, 1, 0);
		syncHud(true);
	}

	let runFrame: FrameRequestCallback = frame;

	function frame(nowMs: number): void {
		if (destroyed || !isRunningPhase() || !scene || scene.isContextLost() || !input) {
			rafId = 0;
			return;
		}
		const dt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
		lastTimeMs = nowMs;

		if (hitstopRemaining > 0) {
			hitstopRemaining = Math.max(0, hitstopRemaining - dt);
			scene.render(sim, 1, dt * 0.25);
			rafId = requestAnimationFrame(runFrame);
			return;
		}

		const allowShake = allowScreenShake();
		let ended = false;
		const stepResult = accumulator.advance(dt, (fixedDt) => {
			if (ended || !isRunningPhase() || !input || !scene) return;
			const inputFrame = input.pollFrame();
			const ev = sim.step(inputFrame, fixedDt);
			if (ev.hitStop > 0) hitstopRemaining = Math.max(hitstopRemaining, ev.hitStop);
			if (ev.shakeMag > 0 || ev.flashAlpha > 0) {
				scene.addEffects(ev.shakeMag, ev.shakeDuration, ev.flashAlpha, ev.flashColor, allowShake);
			}
			audio.dispatchFrameEvents(ev, save.muted);
			if (ev.victory || ev.gameOver) {
				ended = true;
				persistRunOutcome(ev.victory);
				stopLoop();
				audio.syncMusicAndAmbience(sim, save.muted);
				scene.render(sim, 1, dt);
				syncHud(true);
				return;
			}
			if (sim.phase === 'hangar') {
				ended = true;
				input.resetPressedKeys();
				stopLoop();
				audio.syncMusicAndAmbience(sim, save.muted);
				scene.render(sim, 1, dt);
				syncHud(true);
			}
		});
		if (ended) return;

		audio.syncMusicAndAmbience(sim, save.muted);
		scene.render(sim, stepResult.alpha, dt);
		syncHud(false);
		rafId = requestAnimationFrame(runFrame);
	}

	function startLoop(): void {
		if (destroyed || !isRunningPhase() || scene?.isContextLost()) return;
		stopLoop();
		platformAudio.unlock();
		scene?.setTickerActive(true);
		lastTimeMs = performance.now();
		rafId = requestAnimationFrame(runFrame);
	}

	return {
		slug: 'nebula-dash',
		async init(container: HTMLElement, ctx: GameShellContext, onProgress?: (pct: number) => void) {
			runFrame = guardGameCallback(frame, ctx.reportFailure);
			destroyed = false;
			activeAccount = ctx.owner;
			notifyShell = ctx.notifyStateChange ?? null;
			onProgress?.(10);

			stateController = createAccountStateController(
				nebulaSaveDescriptor,
				activeAccount,
				() => !destroyed && (authState.user?.id ?? null) === activeAccount,
				{ online: () => authState.online }
			);
			save = stateController.load();
			save = { ...save, muted: platformAudio.muted };
			sim.autoFire = save.autoFire;
			onProgress?.(30);

			const host = document.createElement('div');
			host.className = 'relative h-full w-full overflow-hidden bg-(--ka-canvas) select-none';
			container.appendChild(host);

			const nextScene = new NebulaPixiScene();
			scene = nextScene;
			await nextScene.init(host, isNightTheme(), {
				onRuntimeError: ctx.reportFailure,
				onContextLost: () => {
					pauseGame(false);
					audio.stopAllLoops();
					notifyShell?.();
				},
				onContextRestored: () => {
					nextScene.render(sim, 1, 0);
					if (sim.phase === 'menu' || sim.phase === 'hangar') {
						audio.syncMusicAndAmbience(sim, save.muted);
					}
					notifyShell?.();
				}
			});
			if (destroyed) {
				nextScene.destroy();
				host.remove();
				return;
			}
			onProgress?.(70);

			const canvas = nextScene.getCanvas() ?? host;
			input = new NebulaInputController({
				surface: canvas,
				screenToWorld: (cx, cy) => nextScene.screenToWorld(cx, cy),
				isGameplayActive: () => isRunningPhase()
			});

			hud = new NebulaHud(host, {
				onDeploy: (diff, ship, dailyMode) => startSortie(diff, ship, dailyMode),
				onResume: () => resumeGame(),
				onRestart: () => {
					const sel = hud?.getSelection() ?? {
						difficulty: save.selectedDifficulty,
						ship: save.selectedShipId,
						dailyMode: sim.dailyMode
					};
					startSortie(sel.difficulty, sel.ship, sel.dailyMode);
				},
				onMainMenu: () => returnToMenu(),
				onContinueEndless: () => {
					if (sim.phase !== 'victory' || scene?.isContextLost()) return;
					sim.continueEndless();
					audio.playUi('warp_sector_jump', save.muted);
					audio.syncMusicAndAmbience(sim, save.muted);
					syncHud(true);
				},
				onSwapShip: (ship) => input?.requestShipSwap(ship),
				onCycleShip: () => input?.requestCycleShip(1),
				onToggleAutoFire: () => {
					const nextAuto = sim.toggleAutoFire();
					save = { ...save, autoFire: nextAuto };
					stateController?.save(save);
					syncHud(true);
				},
				onSelectModule: (id: ModuleId) => {
					sim.selectDraftModule(id);
					audio.playUi('ui_module_draft', save.muted);
					syncHud(true);
				},
				onBuyUpgrade: (id: ShopUpgradeId) => {
					if (sim.buyUpgrade(id)) {
						audio.playUi('ui_upgrade_buy', save.muted);
						syncHud(true);
					}
				},
				onLaunchNext: () => {
					if (sim.phase !== 'hangar' || scene?.isContextLost()) return;
					sim.launchNextSector();
					runReported = false;
					audio.playUi('warp_sector_jump', save.muted);
					audio.syncMusicAndAmbience(sim, save.muted);
					syncHud(true);
					startLoop();
				}
			});
			hud.setSelection(save.selectedDifficulty, save.selectedShipId);

			touch = new NebulaTouchControls(host, {
				onDash: () => input?.triggerDash(),
				onEmp: () => input?.triggerEmp()
			});

			ctx.registerMetricsProvider?.(() => nextScene.getRenderMetrics());
			unregisterBridge =
				ctx.registerShellBridge?.({
					canPause: () =>
						!nextScene.isContextLost() && (isRunningPhase() || sim.phase === 'paused'),
					isPaused: () => sim.phase === 'paused',
					canRestart: () => !nextScene.isContextLost() && sim.phase !== 'menu',
					isMuted: () => save.muted || platformAudio.muted,
					onPauseToggle: () => {
						if (sim.phase === 'paused') resumeGame();
						else pauseGame();
					},
					onRestart: () => {
						const sel = hud?.getSelection() ?? {
							difficulty: save.selectedDifficulty,
							ship: save.selectedShipId,
							dailyMode: sim.dailyMode
						};
						startSortie(sel.difficulty, sel.ship, sel.dailyMode);
					},
					onMuteToggle: () => {
						const next = !save.muted;
						save = { ...save, muted: next };
						platformAudio.setMuted(next);
						stateController?.save(save);
						if (!nextScene.isContextLost()) audio.syncMusicAndAmbience(sim, next);
						notifyShell?.();
					}
				}) ?? null;

			themeObserver = new MutationObserver(
				guardGameCallback(() => {
					nextScene.setTheme(isNightTheme());
				}, ctx.reportFailure)
			);
			themeObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['data-theme']
			});

			const onVisChange = (): void => {
				if (document.hidden && isRunningPhase()) pauseGame();
			};
			const onBlur = (): void => {
				if (isRunningPhase()) pauseGame();
			};
			document.addEventListener('visibilitychange', onVisChange);
			window.addEventListener('blur', onBlur);
			cleanupListeners = () => {
				document.removeEventListener('visibilitychange', onVisChange);
				window.removeEventListener('blur', onBlur);
			};

			onProgress?.(92);
			nextScene.render(sim, 1, 0);
			syncHud(true);
			void stateController.sync().then((merged) => {
				if (destroyed || !merged) return;
				save = merged;
				hud?.setSelection(save.selectedDifficulty, save.selectedShipId);
				syncHud(true);
			});
			onProgress?.(100);
		},
		start() {
			if (!scene?.isContextLost()) audio.syncMusicAndAmbience(sim, save.muted);
			scene?.render(sim, 1, 0);
			syncHud(true);
		},
		pause() {
			pauseGame();
		},
		resume() {
			resumeGame();
		},
		restart() {
			const sel = hud?.getSelection() ?? {
				difficulty: save.selectedDifficulty,
				ship: save.selectedShipId,
				dailyMode: sim.dailyMode
			};
			startSortie(sel.difficulty, sel.ship, sel.dailyMode);
		},
		resize(width: number, height: number) {
			scene?.resize(width, height);
			scene?.render(sim, 1, 0);
		},
		destroy() {
			if (destroyed) return;
			destroyed = true;
			stopLoop();
			cleanupListeners?.();
			cleanupListeners = null;
			themeObserver?.disconnect();
			themeObserver = null;
			unregisterBridge?.();
			unregisterBridge = null;
			input?.destroy();
			input = null;
			touch?.destroy();
			touch = null;
			hud?.destroy();
			hud = null;
			audio.destroy();
			scene?.destroy();
			scene = null;
		}
	};
}
