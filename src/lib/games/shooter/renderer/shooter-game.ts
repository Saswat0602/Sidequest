import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import type { ShooterArenaId, ShooterMedal } from '#lib/games/shooter/game/types.js';
import { WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import { ShooterSimulation } from '#lib/games/shooter/game/engine.js';
import {
	createDefaultShooterSave,
	createShooterScoreSubmission,
	recordShooterRun,
	shooterSaveDescriptor
} from '#lib/games/shooter/progression/save.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import { ShooterPixiScene } from '#lib/games/shooter/renderer/pixi-scene.js';
import { ShooterHudOverlay } from '#lib/games/shooter/renderer/shooter-hud.js';
import {
	createInputFrame,
	ShooterInputController
} from '#lib/games/shooter/renderer/shooter-input.js';
import {
	EMPTY_SHOOTER_TOUCH_STATE,
	ShooterTouchControls
} from '#lib/games/shooter/renderer/shooter-touch.js';
import { loadAssetBatch } from '#lib/platform/assets/asset-loader.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
import { platformPrefs } from '#lib/platform/preferences.svelte.js';
import { createAccountStateController } from '#lib/platform/progression/game-storage.js';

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

export function createShooterGame(): PlayableGame {
	let destroyed = false;
	const sim = new ShooterSimulation('warehouse');
	let save: ShooterSaveData = createDefaultShooterSave();
	let scene: ShooterPixiScene | null = null;
	let hud: ShooterHudOverlay | null = null;
	let touch: ShooterTouchControls | null = null;
	const inputCtrl = new ShooterInputController();
	let stateController: ReturnType<typeof createAccountStateController<ShooterSaveData>> | null =
		null;
	const accumulator = new FixedStepAccumulator();

	const inputScratch = createInputFrame();
	let rafId = 0;
	let lastHudSyncMs = 0;
	let lastTimeMs = 0;
	let hitstopRemaining = 0;
	let activeAccount: string | null = null;
	let ranked: ReturnType<typeof createRankedRun> | undefined;
	let lastMedal: ShooterMedal = 'none';
	let lastIsNewBest = false;
	let initAbort: AbortController | null = null;
	let cleanupListeners: (() => void) | null = null;
	let unregisterBridge: (() => void) | null = null;
	let notifyShell: (() => void) | null = null;

	function isActivePlay(): boolean {
		const p = sim.getPhase();
		return p === 'playing' || p === 'wave-clear';
	}

	function choosePerk(slot: number): boolean {
		if (sim.getPhase() !== 'wave-clear') return false;
		if (sim.choosePerk(slot)) {
			inputCtrl.resetAll();
			renderOverlay();
			startLoop();
		}
		return true;
	}
	function stopLoop(): void {
		if (rafId !== 0) {
			cancelAnimationFrame(rafId);
			retireGameFrame(rafId);
			rafId = 0;
		}
		scene?.setTickerActive(false);
		accumulator.reset();
	}

	function renderOverlay(): void {
		const phase = sim.getPhase();
		const summary = sim.getSummary();
		hud?.updateStats(summary);
		hud?.renderPhase({
			phase,
			save,
			summary,
			medal: lastMedal,
			isNewBest: lastIsNewBest
		});
		touch?.syncVisibility(phase === 'playing');
		notifyShell?.();
	}

	function startArenaRun(arenaId: ShooterArenaId): void {
		if (scene?.isContextLost()) return;
		lastMedal = 'none';
		lastIsNewBest = false;
		hitstopRemaining = 0;
		inputCtrl.resetAll();
		sim.startRun(arenaId, Date.now() & 0x7fffffff, save.selectedWeaponId);
		const snap = sim.getSnapshot();
		scene?.setArena(snap.arena);
		scene?.render(snap, 1, 0, false);
		ranked?.start(arenaId);
		renderOverlay();

		if (!save.muted && !platformAudio.muted) {
			platformAudio.unlock();
			platformAudio.setSlowMo(false);
			void platformAudio.preloadLaterSfx('shooter');
			void platformAudio.playBgm('shooter', 'bgm_combat', 0.44);
		}
		startLoop();
	}

	function finishRun(): void {
		stopLoop();
		inputCtrl.resetAll();
		platformAudio.stopBgm(0.18);
		const summary = sim.getSummary();
		const report = {
			arenaId: summary.arenaId,
			score: summary.score,
			wave: summary.wave,
			wavesCleared: summary.wavesCleared,
			kills: summary.kills,
			critKills: summary.critKills,
			barrelKills: summary.barrelKills,
			shotsFired: summary.shotsFired,
			shotsHit: summary.shotsHit,
			durationMs: summary.elapsedMs
		};
		const outcome = recordShooterRun(save, report);
		save = outcome.save;
		lastMedal = outcome.medal;
		lastIsNewBest = outcome.isNewBest;
		stateController?.save(save);
		void stateController?.sync();

		if (summary.kills > 0) void ranked?.finish(createShooterScoreSubmission(report));
		renderOverlay();
	}

	function dispatchAudioAndFx(
		events: ReturnType<ShooterSimulation['stepFixed']>,
		arenaWidth: number
	): void {
		const muted = save.muted || platformAudio.muted;
		const panForX = (x: number): number =>
			Math.max(-0.85, Math.min(0.85, (x - arenaWidth * 0.5) / (arenaWidth * 0.5)));

		if (events.firedWeapon) {
			const spec = WEAPON_SPECS[events.firedWeapon];
			if (!muted) platformAudio.play('shooter', spec.audioCue, { pan: panForX(events.firedX) });
			const recoilPx =
				events.firedWeapon === 'railgun'
					? 9
					: events.firedWeapon === 'shotgun'
						? 7
						: events.firedWeapon === 'smg'
							? 2.8
							: 4.5;
			scene?.triggerMuzzleFlash(events.firedWeapon === 'railgun' ? 0.095 : 0.06, recoilPx);
			scene?.triggerShake(spec.screenShake, 0.09);
		}
		if (events.dryClicked && !muted) platformAudio.play('shooter', 'dry_click');
		if (events.reloaded && !muted) platformAudio.play('shooter', 'reload');
		if (events.activeReloadSuccess) {
			if (!muted) {
				platformAudio.playSynthTone({
					fromFreq: 560,
					toFreq: 880,
					durationSec: 0.14,
					volume: 0.25,
					type: 'triangle'
				});
			}
			const p = sim.getSnapshot().player;
			scene?.emitSparks(p.x, p.y, 12, 180, 0xfef08a);
		}
		if (events.activeReloadFailed && !muted) {
			platformAudio.play('shooter', 'dry_click', { rate: 0.72 });
		}
		if (events.dodged && !muted) platformAudio.play('shooter', 'dodge_roll');
		if (events.hitEnemy && !muted) {
			platformAudio.play('shooter', 'hit_marker', {
				pan: panForX(events.hitX),
				velocity: 0.7,
				combo: sim.getSummary().comboCount
			});
		}
		if (events.critKill) {
			if (!muted) {
				platformAudio.play('shooter', 'crit_kill', {
					pan: panForX(events.critKillX),
					combo: sim.getSummary().comboCount
				});
			}
			const isRail = sim.getSummary().activeWeapon === 'railgun';
			hitstopRemaining = Math.max(hitstopRemaining, isRail ? 0.048 : 0.032);
		}
		if (events.barrelExploded) {
			if (!muted) platformAudio.play('shooter', 'barrel_explode', { pan: panForX(events.barrelX) });
			const sparkColor =
				events.barrelKind === 'cryo'
					? 0x8dd3ff
					: events.barrelKind === 'shock'
						? 0x7dd3fc
						: 0xdb8c5a;
			scene?.emitSparks(events.barrelX, events.barrelY, 18, 280, sparkColor);
			scene?.triggerShake(events.barrelKind === 'fuel' ? 9 : 6.5, 0.2);
			hitstopRemaining = Math.max(hitstopRemaining, events.barrelKind === 'fuel' ? 0.042 : 0.03);
		}
		if (events.grenadeExploded) {
			if (!muted)
				platformAudio.play('shooter', 'barrel_explode', { pan: panForX(events.grenadeX) });
			scene?.emitSparks(events.grenadeX, events.grenadeY, 22, 310, 0xe8a44a);
			scene?.triggerShake(8.5, 0.18);
			hitstopRemaining = Math.max(hitstopRemaining, 0.045);
		}
		if (events.pickedUp && !muted) platformAudio.play('shooter', 'pickup_ammo');
		if (events.waveCleared && !muted) platformAudio.play('shooter', 'wave_clear');
		if (events.playerHurt) {
			scene?.triggerShake(5.5, 0.12);
		}
		if (events.gameOver) finishRun();
	}

	let runFrame: FrameRequestCallback = frame;

	function frame(nowMs: number): void {
		retireGameFrame(rafId);
		if (destroyed || !isActivePlay() || !scene || scene.isContextLost()) {
			rafId = 0;
			return;
		}
		const dt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
		lastTimeMs = nowMs;

		if (hitstopRemaining > 0) {
			hitstopRemaining = Math.max(0, hitstopRemaining - dt);
			scene.render(sim.getSnapshot(), 1, dt, shakeEnabled());
			rafId = requestGameFrame(runFrame);
			return;
		}

		const snapBefore = sim.getSnapshot();
		const stepResult = accumulator.advance(dt, (fixedDt) => {
			if (sim.getPhase() !== 'playing') return;
			inputCtrl.poll(
				snapBefore.player.x,
				snapBefore.player.y,
				(cx, cy, out) => scene?.screenToWorld(cx, cy, out),
				inputScratch
			);
			const events = sim.stepFixed(fixedDt, inputScratch);
			if (
				events.firedWeapon ||
				events.hitEnemy ||
				events.killBurstCount > 0 ||
				events.barrelExploded ||
				events.grenadeExploded ||
				events.bossDefeated
			) {
				scene?.emitCombat(events, snapBefore.player);
			}
			if (events.heavyKill) hitstopRemaining = Math.max(hitstopRemaining, 0.035);
			dispatchAudioAndFx(events, snapBefore.arena.width);
		});

		if (sim.getPhase() === 'wave-clear') {
			stopLoop();
			inputCtrl.resetAll();
			scene.render(sim.getSnapshot(), 1, 0, false);
			renderOverlay();
			return;
		}
		if (isActivePlay()) {
			const snap = sim.getSnapshot();
			if (nowMs - lastHudSyncMs >= 48) {
				lastHudSyncMs = nowMs;
				hud?.updateStats(snap.summary);
			}
			scene.render(snap, stepResult.alpha, dt, shakeEnabled());
			rafId = requestGameFrame(runFrame);
		}
	}

	function startLoop(): void {
		if (destroyed || sim.getPhase() !== 'playing' || rafId !== 0 || scene?.isContextLost()) return;
		scene?.setTickerActive(true);
		lastTimeMs = performance.now();
		accumulator.reset();
		rafId = requestGameFrame(runFrame);
	}

	return {
		slug: 'shooter',
		async init(container: HTMLElement, ctx: GameShellContext, onProgress?: (pct: number) => void) {
			runFrame = guardGameCallback(frame, ctx.reportFailure);
			destroyed = false;
			activeAccount = ctx.owner;
			ranked = createRankedRun('shooter', activeAccount, authState);
			notifyShell = ctx.notifyStateChange ?? null;
			initAbort = new AbortController();

			stateController = createAccountStateController(
				shooterSaveDescriptor,
				activeAccount,
				() => (authState.user?.id ?? null) === activeAccount,
				{ online: () => authState.online }
			);
			save = stateController.load();
			save = { ...save, muted: platformAudio.muted };
			sim.selectWeapon(save.selectedWeaponId);
			sim.selectArena(save.selectedArenaId);
			void stateController.sync().then((merged) => {
				if (!destroyed && merged) {
					save = merged;
					if (sim.getPhase() === 'menu') {
						sim.selectWeapon(save.selectedWeaponId);
						sim.selectArena(save.selectedArenaId);
						scene?.setArena(sim.getSnapshot().arena);
						scene?.render(sim.getSnapshot(), 1, 0, false);
					}
					renderOverlay();
				}
			});

			hud = new ShooterHudOverlay(container, {
				choosePerk,
				onSelectArena: (arenaId) => {
					save = { ...save, selectedArenaId: arenaId };
					stateController?.save(save);
					sim.selectArena(arenaId);
					scene?.setArena(sim.getSnapshot().arena);
					scene?.render(sim.getSnapshot(), 1, 0, false);
					renderOverlay();
				},
				onSelectMenuWeapon: (weaponId) => {
					save = { ...save, selectedWeaponId: weaponId };
					stateController?.save(save);
					sim.selectWeapon(weaponId);
					scene?.render(sim.getSnapshot(), 1, 0, false);
					renderOverlay();
				},
				onStartPlay: () => startArenaRun(save.selectedArenaId),
				onResume: () => this.resume(),
				onRestart: () => this.restart(),
				onBackToMenu: () => {
					stopLoop();
					inputCtrl.resetAll();
					platformAudio.stopBgm(0.15);
					platformAudio.setSlowMo(false);
					sim.selectWeapon(save.selectedWeaponId);
					sim.selectArena(save.selectedArenaId);
					const snap = sim.getSnapshot();
					scene?.setArena(snap.arena);
					scene?.render(snap, 1, 0, false);
					renderOverlay();
				},
				onSelectWeapon: (weaponId) => {
					if (isActivePlay()) inputCtrl.queueSwitchWeapon(weaponId);
				},
				onCycleWeapon: () => {
					if (isActivePlay()) inputCtrl.queueCycleWeapon(1);
				},
				onReload: () => {
					if (isActivePlay()) inputCtrl.queueReload();
				}
			});

			touch = new ShooterTouchControls(hud.root);
			inputCtrl.setTouchProvider(() => touch?.consumeState() ?? EMPTY_SHOOTER_TOUCH_STATE);

			const nextScene = new ShooterPixiScene();
			scene = nextScene;

			await loadAssetBatch(
				[
					{
						id: 'pixi-renderer',
						weight: 3,
						load: () =>
							nextScene.init(hud?.canvasSlot ?? container, isNightTheme(), {
								onRuntimeError: ctx.reportFailure,
								onContextLost: () => {
									this.pause();
									platformAudio.stopBgm();
									notifyShell?.();
								},
								onContextRestored: () => {
									nextScene.render(sim.getSnapshot(), 1, 0, false);
									notifyShell?.();
								}
							})
					}
				],
				{ signal: initAbort.signal, onProgress }
			);

			if (destroyed) return;
			scene.setArena(sim.getSnapshot().arena);
			scene.render(sim.getSnapshot(), 1, 0, false);
			renderOverlay();
			unregisterBridge =
				ctx.registerShellBridge?.({
					canPause: () =>
						!nextScene.isContextLost() && (isActivePlay() || sim.getPhase() === 'paused'),
					isPaused: () => sim.getPhase() === 'paused',
					canRestart: () => !nextScene.isContextLost() && sim.getPhase() !== 'menu',
					isMuted: () => platformAudio.muted,
					onPauseToggle: () => (isActivePlay() ? this.pause() : this.resume()),
					onRestart: () => this.restart(),
					onMuteToggle: () => {
						const next = !platformAudio.muted;
						platformAudio.setMuted(next);
						save = { ...save, muted: next };
						stateController?.save(save);
						notifyShell?.();
					}
				}) ?? null;

			cleanupListeners = inputCtrl.attach(hud.canvasSlot, {
				choosePerk,
				isPlaying: isActivePlay,
				onAutoPause: () => this.pause(),
				onThemeToggle: () => {
					scene?.setTheme(isNightTheme());
					if (sim.getPhase() !== 'playing') scene?.render(sim.getSnapshot(), 1, 0, false);
				}
			});
		},
		start() {
			if (!destroyed) renderOverlay();
		},
		pause() {
			if (!isActivePlay()) return;
			sim.setPaused(true);
			inputCtrl.resetAll();
			stopLoop();
			platformAudio.setSlowMo(true);
			scene?.render(sim.getSnapshot(), 1, 0, false);
			renderOverlay();
		},
		resume() {
			if (sim.getPhase() !== 'paused' || scene?.isContextLost()) return;
			sim.setPaused(false);
			platformAudio.setSlowMo(false);
			if (!save.muted && !platformAudio.muted && !platformAudio.isBgmActive()) {
				void platformAudio.playBgm('shooter', 'bgm_combat', 0.44);
			}
			renderOverlay();
			startLoop();
		},
		restart() {
			startArenaRun(save.selectedArenaId);
		},
		resize(width: number, height: number) {
			scene?.resize(width, height);
			if (sim.getPhase() !== 'playing') scene?.render(sim.getSnapshot(), 1, 0, false);
		},
		destroy() {
			destroyed = true;
			ranked?.dispose();
			initAbort?.abort();
			initAbort = null;
			stopLoop();
			inputCtrl.resetAll();
			cleanupListeners?.();
			cleanupListeners = null;
			unregisterBridge?.();
			unregisterBridge = null;
			notifyShell = null;
			platformAudio.stopBgm(0.15);
			touch?.destroy();
			touch = null;
			scene?.destroy();
			scene = null;
			hud?.destroy();
			hud = null;
		}
	};
}
