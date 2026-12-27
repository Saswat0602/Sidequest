import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import {
	computeShooterRunReward,
	SHOOTER_MAX_LEVEL
} from '#lib/games/shooter/game/armory-catalog.js';
import type {
	ShooterArenaId,
	ShooterFireMode,
	ShooterMedal,
	ShooterRank,
	ShooterUpgradeId,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import { SHOOTER_MIN_RUN_DURATION_MS } from '#lib/games/shooter/game/rules.js';
import { WEAPON_SPECS } from '#lib/games/shooter/game/weapons.js';
import { ShooterSimulation } from '#lib/games/shooter/game/engine.js';
import {
	applyShooterPurchase,
	readShooterEconomy,
	toggleShooterLoadoutWeapon
} from '#lib/games/shooter/progression/economy.js';
import {
	createDefaultShooterSave,
	createShooterScoreSubmission,
	parseShooterSave,
	recordShooterRun,
	shooterSaveDescriptor
} from '#lib/games/shooter/progression/save.js';
import type { ShooterSaveData } from '#lib/games/shooter/progression/types.js';
import {
	applyRunRewardToWallet,
	type RunRewardSummary
} from '#lib/platform/progression/economy.js';
import {
	createPurchaseId,
	submitServerPurchase
} from '#lib/platform/progression/purchase-client.js';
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
	let lastRank: ShooterRank = 'none';
	let lastIsNewBest = false;
	let lastRewardSummary: RunRewardSummary | null = null;
	let purchasePending = false;
	let economyError: string | null = null;
	let waveBreatherUntilMs = 0;
	let waveBreatherTimer: ReturnType<typeof setTimeout> | null = null;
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
			clearWaveBreather();
			inputCtrl.resetAll();
			renderOverlay();
			startLoop();
		}
		return true;
	}
	function clearWaveBreather(): void {
		if (waveBreatherTimer !== null) {
			clearTimeout(waveBreatherTimer);
			waveBreatherTimer = null;
		}
		waveBreatherUntilMs = 0;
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
			rank: lastRank,
			isNewBest: lastIsNewBest,
			rewardSummary: lastRewardSummary,
			showWaveBreather: phase === 'wave-clear' && performance.now() < waveBreatherUntilMs
		});
		touch?.syncVisibility(phase === 'playing');
		notifyShell?.();
	}

	function setFireMode(mode: ShooterFireMode): void {
		if (save.fireMode === mode && sim.getFireMode() === mode) return;
		save = { ...save, fireMode: mode };
		sim.setFireMode(mode);
		stateController?.save(save);
		renderOverlay();
	}

	function toggleFireMode(): void {
		setFireMode(sim.getFireMode() === 'auto' ? 'manual' : 'auto');
	}

	function executePurchase(kind: 'weapon' | 'upgrade', itemId: string): void {
		if (purchasePending) return;
		economyError = null;
		const purchaseId = createPurchaseId();
		const signedIn = (authState.user?.id ?? null) !== null && authState.user?.id === activeAccount;
		if (!signedIn) {
			const local = applyShooterPurchase(save, kind, itemId, purchaseId);
			if (!local.ok) {
				economyError = local.error;
			} else {
				save = local.save;
				stateController?.save(save);
			}
			hud?.refreshSubModals(save, false, economyError);
			renderOverlay();
			return;
		}
		purchasePending = true;
		hud?.refreshSubModals(save, true, null);
		void submitServerPurchase({
			slug: 'shooter',
			accountId: activeAccount ?? '',
			request: { purchaseId, kind, itemId },
			online: authState.online
		}).then((res) => {
			purchasePending = false;
			if (destroyed) return;
			if (!res.ok) {
				economyError = res.error;
			} else {
				save = parseShooterSave(res.purchase.state);
				stateController?.save(save);
			}
			hud?.refreshSubModals(save, false, economyError);
			renderOverlay();
		});
	}

	function startArenaRun(arenaId: ShooterArenaId): void {
		if (scene?.isContextLost()) return;
		lastMedal = 'none';
		lastRank = 'none';
		lastIsNewBest = false;
		lastRewardSummary = null;
		economyError = null;
		clearWaveBreather();
		hitstopRemaining = 0;
		inputCtrl.resetAll();
		const econ = readShooterEconomy(save);
		const starter = econ.unlockedWeapons.includes(save.selectedWeaponId)
			? save.selectedWeaponId
			: econ.loadout[0];
		sim.startRun(arenaId, Date.now() & 0x7fffffff, starter, {
			operatorLevel: econ.wallet.level,
			upgrades: econ.upgrades,
			loadout: econ.loadout
		});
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
			durationMs: summary.elapsedMs,
			peakCombo: summary.peakCombo
		};
		const outcome = recordShooterRun(save, report);
		save = outcome.save;
		lastMedal = outcome.medal;
		lastRank = outcome.rank;
		lastIsNewBest = outcome.isNewBest;

		const econ = readShooterEconomy(save);
		const rewardDelta = computeShooterRunReward({
			score: summary.score,
			wavesCleared: summary.wavesCleared,
			kills: summary.kills,
			critKills: summary.critKills,
			barrelKills: summary.barrelKills,
			durationMs: summary.elapsedMs,
			rank: outcome.rank,
			scavengerRank: econ.upgrades.scavenger
		});
		const reward = applyRunRewardToWallet(econ.wallet, rewardDelta, SHOOTER_MAX_LEVEL);
		lastRewardSummary = reward;
		const signedIn = (authState.user?.id ?? null) !== null && authState.user?.id === activeAccount;
		if (!signedIn && (reward.xpEarned > 0 || reward.coinsEarned > 0)) {
			save = { ...save, wallet: reward.wallet };
		}

		stateController?.save(save);
		void stateController?.sync();

		if (
			summary.kills > 0 &&
			summary.score >= 50 &&
			summary.elapsedMs >= SHOOTER_MIN_RUN_DURATION_MS
		) {
			void ranked?.finish(createShooterScoreSubmission(report));
		}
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
			if (!muted) {
				platformAudio.play('shooter', spec.audioCue, {
					pan: panForX(events.firedX),
					...(spec.pitchRate ? { rate: spec.pitchRate } : {})
				});
			}
			const recoilPx =
				events.firedWeapon === 'railgun' || events.firedWeapon === 'plasma'
					? 9
					: events.firedWeapon === 'shotgun'
						? 7
						: events.firedWeapon === 'smg' || events.firedWeapon === 'flamer'
							? 2.8
							: 4.5;
			scene?.triggerMuzzleFlash(
				events.firedWeapon === 'railgun' || events.firedWeapon === 'plasma' ? 0.095 : 0.06,
				recoilPx
			);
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
		if (events.grenadeThrown && !muted) {
			platformAudio.playSynthTone({
				fromFreq: 240,
				toFreq: 520,
				durationSec: 0.11,
				volume: 0.18,
				type: 'sine'
			});
		}
		if (events.sniperLocked && !muted) {
			platformAudio.playSynthTone({
				fromFreq: 980,
				toFreq: 1320,
				durationSec: 0.09,
				volume: 0.16,
				type: 'square'
			});
		}
		if (events.bossEnraged) {
			if (!muted) {
				platformAudio.playSynthTone({
					fromFreq: 150,
					toFreq: 72,
					durationSec: 0.42,
					volume: 0.28,
					type: 'sawtooth'
				});
			}
			scene?.triggerShake(10, 0.28);
			hitstopRemaining = Math.max(hitstopRemaining, 0.055);
		}
		if (events.bossDefeated) {
			if (!muted) {
				platformAudio.playSynthTone({
					fromFreq: 220,
					toFreq: 55,
					durationSec: 0.55,
					volume: 0.3,
					type: 'sawtooth'
				});
			}
			scene?.triggerShake(12, 0.36);
			hitstopRemaining = Math.max(hitstopRemaining, 0.055);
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
			clearWaveBreather();
			waveBreatherUntilMs = performance.now() + 1400;
			scene.render(sim.getSnapshot(), 1, 0, false);
			renderOverlay();
			waveBreatherTimer = setTimeout(() => {
				waveBreatherTimer = null;
				if (!destroyed && sim.getPhase() === 'wave-clear') renderOverlay();
			}, 1420);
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
			sim.setFireMode(save.fireMode);
			void stateController.sync().then((merged) => {
				if (!destroyed && merged) {
					save = merged;
					sim.setFireMode(save.fireMode);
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
				onSelectMenuWeapon: (weaponId: WeaponId) => {
					const econ = readShooterEconomy(save);
					if (!econ.unlockedWeapons.includes(weaponId)) return;
					const nextLoadout = econ.loadout.includes(weaponId)
						? econ.loadout
						: [...econ.loadout.slice(0, 3), weaponId];
					save = { ...save, selectedWeaponId: weaponId, loadout: nextLoadout };
					stateController?.save(save);
					sim.selectWeapon(weaponId);
					scene?.render(sim.getSnapshot(), 1, 0, false);
					hud?.refreshSubModals(save, purchasePending, economyError);
					renderOverlay();
				},
				onToggleLoadout: (weaponId: WeaponId) => {
					const next = toggleShooterLoadoutWeapon(save, weaponId);
					if (!next) return;
					save = next;
					stateController?.save(save);
					sim.selectWeapon(save.selectedWeaponId);
					hud?.refreshSubModals(save, purchasePending, economyError);
					renderOverlay();
				},
				onBuyWeapon: (weaponId: WeaponId) => executePurchase('weapon', weaponId),
				onBuyUpgrade: (upgradeId: ShooterUpgradeId) => executePurchase('upgrade', upgradeId),
				onSetFireMode: setFireMode,
				onToggleFireMode: toggleFireMode,
				onStartPlay: () => startArenaRun(save.selectedArenaId),
				onResume: () => this.resume(),
				onRestart: () => this.restart(),
				onBackToMenu: () => {
					clearWaveBreather();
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
				},
				onThrowGrenade: () => {
					if (isActivePlay()) inputCtrl.queueGrenade();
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
				weaponForSlot: (slotIdx) => sim.getSummary().loadout[slotIdx] ?? null,
				isPlaying: isActivePlay,
				onAutoPause: () => this.pause(),
				onToggleFireMode: toggleFireMode,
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
			clearWaveBreather();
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
