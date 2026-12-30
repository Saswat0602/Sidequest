import { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { FLEET_SHIPS, type FleetShipId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { DifficultyId, ModuleId, ShopUpgradeId } from '#lib/games/nebula-dash/game/types.js';
import { readNebulaEconomy } from '#lib/games/nebula-dash/progression/economy.js';
import {
	loadNebulaGhost,
	NebulaGhostRecorder,
	sampleGhostAtTime,
	saveNebulaGhostIfBest,
	type NebulaGhostPose,
	type NebulaGhostRecording
} from '#lib/games/nebula-dash/progression/replay-ghost.js';
import { createDefaultNebulaSave } from '#lib/games/nebula-dash/progression/save.js';
import type { NebulaSaveData } from '#lib/games/nebula-dash/progression/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import { NebulaAudioDirector } from '#lib/games/nebula-dash/renderer/nebula-audio.js';
import {
	allowNebulaScreenShake,
	applyServerRunRewards,
	bindNebulaSessionLifecycle,
	createNebulaAccountController,
	executeNebulaPurchase,
	mountNebulaPixiScene,
	prepareNebulaSortie,
	resolveRunOutcome,
	selectUnlockedFleetShip,
	selectUnlockedSkin,
	toggleFleetBayEquip,
	type RunRewardViewState
} from '#lib/games/nebula-dash/renderer/nebula-economy-bridge.js';
import { NebulaHud, type NebulaHudCallbacks } from '#lib/games/nebula-dash/renderer/nebula-hud.js';
import { mountNebulaTheme } from '#lib/games/nebula-dash/renderer/nebula-theme.js';
import type { NebulaInputController } from '#lib/games/nebula-dash/renderer/nebula-input.js';
import {
	createNebulaInputAndTouch,
	type NebulaTouchControls
} from '#lib/games/nebula-dash/renderer/nebula-touch.js';
import type { NebulaPixiScene } from '#lib/games/nebula-dash/renderer/pixi-scene.js';
import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
import type { AccountStateController } from '#lib/platform/progression/game-storage.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';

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
	let stateController: AccountStateController<NebulaSaveData> | null = null;

	let rafId = 0;
	let lastTimeMs = 0;
	let hitstopRemaining = 0;
	let lastHudSyncMs = 0;
	let runReported = false;
	let activeAccount: string | null = null;
	let purchasePending = false;
	let economyError: string | null = null;
	let appliedSkin: ShipSkinId = 'factory';
	let rewardView: RunRewardViewState = { status: 'idle', summary: null };
	let ranked: ReturnType<typeof createRankedRun> | undefined;
	let notifyShell: (() => void) | null = null;
	const ghostRecorder = new NebulaGhostRecorder();
	const ghostPose: NebulaGhostPose = { active: false, x: 0, y: 0, tilt: 0 };
	let activeGhost: NebulaGhostRecording | null = null;
	const cleanups: (() => void)[] = [];

	const isRunningPhase = (): boolean => sim.phase === 'playing' || sim.phase === 'warping';
	const syncAudio = () => !scene?.isContextLost() && audio.syncMusicAndAmbience(sim, save.muted);
	const syncSceneHud = () => {
		syncAudio();
		scene?.render(sim, 1, 0);
		syncHud(true);
	};

	function stopLoop(): void {
		if (rafId !== 0) {
			cancelAnimationFrame(rafId);
			retireGameFrame(rafId);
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
		hud.sync(
			sim.phase,
			summary,
			sim.player,
			save,
			rewardView,
			{
				purchasePending,
				error: economyError
			},
			scene?.getWorldOffsetX() ?? 0
		);
		touch?.sync(sim.phase, summary);
		if (force) notifyShell?.();
	}

	async function applyLiveSkin(skinId: ShipSkinId): Promise<void> {
		if (!scene) return;
		await scene.setSkin(skinId);
		if (destroyed) return;
		appliedSkin = skinId;
		if (sim.phase === 'menu' || sim.phase === 'hangar' || sim.phase === 'paused')
			scene.render(sim, 1, 0);
		syncHud(true);
	}

	async function handlePurchase(kind: 'ship' | 'skin' | 'upgrade', itemId: string): Promise<void> {
		if (purchasePending || destroyed) return;
		purchasePending = true;
		economyError = null;
		syncHud(true);
		try {
			const res = await executeNebulaPurchase({
				save,
				activeAccount,
				kind,
				itemId,
				stateController
			});
			if (destroyed) return;
			if (!res.ok) {
				economyError = res.error;
				return;
			}
			save = res.save;
			if (!res.duplicate) audio.playUi('ui_upgrade_buy', save.muted);
			const econ = readNebulaEconomy(save);
			if (kind === 'ship') hud?.setSelection(save.selectedDifficulty, econ.selectedFleetShip);
			if (kind === 'skin' && econ.selectedSkinId !== appliedSkin)
				await applyLiveSkin(econ.selectedSkinId);
		} finally {
			purchasePending = false;
			if (!destroyed) syncHud(true);
		}
	}

	function persistRunOutcome(isVictory: boolean): void {
		if (runReported) return;
		runReported = true;
		const out = resolveRunOutcome({
			save,
			summary: sim.getSummary(),
			dailyMode: sim.dailyMode,
			activeFleetShip: sim.economy.activeFleetShip,
			isVictory,
			isGuest: activeAccount === null,
			isOnline: authState.online
		});
		save = out.save;
		rewardView = out.rewardView;
		saveNebulaGhostIfBest(sim.difficulty, sim.score, ghostRecorder.getSamples());
		if (out.leveledUp) audio.playUi('sector_clear_fanfare', save.muted);
		stateController?.save(save);
		if (activeAccount !== null) void stateController?.sync();
		if (out.submission) void ranked?.finish(out.submission);
	}

	function startSortie(
		diff: DifficultyId,
		fleetShip: FleetShipId,
		daily = false,
		rush = false
	): void {
		if (scene?.isContextLost()) return;
		runReported = false;
		hitstopRemaining = 0;
		economyError = null;
		rewardView = { status: 'idle', summary: null };
		input?.resetPressedKeys();
		const prep = prepareNebulaSortie(save, diff, daily, rush, fleetShip);
		save = prep.save;
		stateController?.save(save);
		sim.autoFire = save.autoFire;
		sim.startRun(diff, prep.startShip, prep.seed, daily, rush, prep.economyConfig);
		ghostRecorder.reset();
		activeGhost = rush ? null : loadNebulaGhost(diff);
		scene?.setGhostPose(false, 0, 0, 0, 'player_valkyrie');
		ranked?.start(rush ? 'boss-rush' : diff);
		audio.playUi('difficulty_select', save.muted);
		syncSceneHud();
		startLoop();
	}

	function restartCurrent(): void {
		const sel = hud?.getSelection();
		startSortie(
			sel?.difficulty ?? save.selectedDifficulty,
			sel?.fleetShip ?? readNebulaEconomy(save).selectedFleetShip,
			sel?.dailyMode ?? sim.dailyMode,
			sel?.bossRush ?? sim.bossRush
		);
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
		syncAudio();
		syncHud(true);
		startLoop();
	}

	function returnToMenu(): void {
		input?.resetPressedKeys();
		stopLoop();
		economyError = null;
		rewardView = { status: 'idle', summary: null };
		activeGhost = null;
		scene?.setGhostPose(false, 0, 0, 0, 'player_valkyrie');
		sim.returnToMenu();
		syncSceneHud();
	}

	let runFrame: FrameRequestCallback = frame;

	function frame(nowMs: number): void {
		retireGameFrame(rafId);
		if (destroyed || !isRunningPhase() || !scene || scene.isContextLost() || !input) {
			rafId = 0;
			return;
		}
		const dt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
		lastTimeMs = nowMs;
		if (hitstopRemaining > 0) {
			hitstopRemaining = Math.max(0, hitstopRemaining - dt);
			scene.render(sim, 1, dt * 0.25);
			rafId = requestGameFrame(runFrame);
			return;
		}
		const allowShake = allowNebulaScreenShake();
		let ended = false;
		const stepResult = accumulator.advance(dt, (fixedDt) => {
			if (ended || !isRunningPhase() || !input || !scene) return;
			const ev = sim.step(input.pollFrame(), fixedDt);
			if (ev.hitStop > 0) hitstopRemaining = Math.max(hitstopRemaining, ev.hitStop);
			if (ev.shakeMag > 0 || ev.flashAlpha > 0)
				scene.addEffects(ev.shakeMag, ev.shakeDuration, ev.flashAlpha, ev.flashColor, allowShake);
			audio.dispatchFrameEvents(ev, save.muted);
			if (ev.victory || ev.gameOver || sim.phase === 'hangar') {
				ended = true;
				if (ev.victory || ev.gameOver) persistRunOutcome(ev.victory);
				else input.resetPressedKeys();
				stopLoop();
				syncAudio();
				scene.render(sim, 1, dt);
				syncHud(true);
			}
		});
		if (ended) return;
		ghostRecorder.record(sim.elapsedMs, sim.player.x, sim.player.y, sim.player.tilt);
		sampleGhostAtTime(activeGhost, sim.elapsedMs, ghostPose);
		scene.setGhostPose(
			ghostPose.active,
			ghostPose.x,
			ghostPose.y,
			ghostPose.tilt,
			FLEET_SHIPS[sim.economy.activeFleetShip].sprite
		);
		syncAudio();
		scene.render(sim, stepResult.alpha, dt);
		syncHud(false);
		rafId = requestGameFrame(runFrame);
	}

	function startLoop(): void {
		if (destroyed || !isRunningPhase() || scene?.isContextLost()) return;
		stopLoop();
		platformAudio.unlock();
		lastTimeMs = performance.now();
		rafId = requestGameFrame(runFrame);
	}

	function buildHudCallbacks(): NebulaHudCallbacks {
		const edit = (
			res:
				| { readonly ok: true; readonly save: NebulaSaveData }
				| { readonly ok: false; readonly error: string }
		): boolean => {
			economyError = res.ok ? null : res.error;
			if (res.ok) {
				save = res.save;
				stateController?.save(save);
				audio.playUi('ship_switch', save.muted);
			}
			syncHud(true);
			return res.ok;
		};
		const cueHud = (cue: 'warp_sector_jump' | 'ui_module_draft' | 'ui_upgrade_buy') => {
			audio.playUi(cue, save.muted);
			if (cue === 'warp_sector_jump') syncAudio();
			syncHud(true);
		};
		return {
			onDeploy: (d, f, daily, rush) => startSortie(d, f, daily, rush),
			onSelectShip: (id) => edit(selectUnlockedFleetShip(save, id)),
			onToggleBay: (id) => edit(toggleFleetBayEquip(save, id)),
			onSelectOrdnance: (ordId) => {
				save = { ...save, selectedOrdnance: ordId };
				stateController?.save(save);
				audio.playUi('ship_switch', save.muted);
				syncHud(true);
			},
			onSelectSkin: (skinId) =>
				edit(selectUnlockedSkin(save, skinId)) && void applyLiveSkin(skinId),
			onPurchase: (kind, itemId) => void handlePurchase(kind, itemId),
			onResume: resumeGame,
			onRestart: restartCurrent,
			onMainMenu: returnToMenu,
			onContinueEndless: () => {
				if (sim.phase !== 'victory' || scene?.isContextLost()) return;
				sim.continueEndless();
				cueHud('warp_sector_jump');
			},
			onSwapBay: (bay) => input?.requestBaySwap(bay),
			onCycleShip: () => input?.requestCycleShip(1),
			onToggleAutoFire: () => {
				save = { ...save, autoFire: sim.toggleAutoFire() };
				stateController?.save(save);
				syncHud(true);
			},
			onToggleMouseFollow: () => {
				const next = !(save.mouseFollow === true);
				save = { ...save, mouseFollow: next };
				input?.setMouseFollow(next);
				hud?.setMouseFollow(next);
				stateController?.save(save);
				syncHud(true);
			},
			onBomb: () => input?.triggerBomb(),
			onUltimate: () => input?.triggerUltimate(),
			onSelectModule: (id: ModuleId) => {
				sim.selectDraftModule(id);
				cueHud('ui_module_draft');
			},
			onBuyUpgrade: (id: ShopUpgradeId) => sim.buyUpgrade(id) && cueHud('ui_upgrade_buy'),
			onLaunchNext: () => {
				if (sim.phase !== 'hangar' || scene?.isContextLost()) return;
				sim.launchNextSector();
				runReported = false;
				cueHud('warp_sector_jump');
				startLoop();
			}
		};
	}

	function mountControls(
		host: HTMLElement,
		nextScene: NebulaPixiScene,
		ctx: GameShellContext,
		fleetShip: FleetShipId
	): void {
		({ input, touch } = createNebulaInputAndTouch(
			nextScene.getCanvas() ?? host,
			host,
			(cx, cy) => nextScene.screenToWorld(cx, cy),
			isRunningPhase,
			() => {
				if (sim.phase === 'paused') resumeGame();
				else if (isRunningPhase()) pauseGame();
			}
		));
		hud = new NebulaHud(host, buildHudCallbacks());
		hud.setSelection(save.selectedDifficulty, fleetShip);
		input?.setMouseFollow(save.mouseFollow === true);
		hud.setMouseFollow(save.mouseFollow === true);
		if (!stateController) return;
		cleanups.push(
			bindNebulaSessionLifecycle(ctx, {
				stateController,
				isDestroyed: () => destroyed,
				isContextLost: () => nextScene.isContextLost(),
				isRunning: isRunningPhase,
				isPaused: () => sim.phase === 'paused',
				isMenu: () => sim.phase === 'menu',
				isMuted: () => save.muted || platformAudio.muted,
				onPause: pauseGame,
				onResume: resumeGame,
				onRestart: restartCurrent,
				onThemeChange: (isNight) => nextScene.setTheme(isNight),
				onMuteToggle: () => {
					save = { ...save, muted: !save.muted };
					platformAudio.setMuted(save.muted);
					stateController?.save(save);
					syncAudio();
					notifyShell?.();
				},
				onRewards: (rewards) => {
					save = applyServerRunRewards(save, rewards);
					stateController?.applyAuthoritativeState(save);
					rewardView = { status: 'confirmed', summary: rewards };
					if (rewards.leveledUp) audio.playUi('sector_clear_fanfare', save.muted);
					syncHud(true);
				},
				onCloudMerged: (merged) => {
					save = merged;
					const econ = readNebulaEconomy(save);
					hud?.setSelection(save.selectedDifficulty, econ.selectedFleetShip);
					if (econ.selectedSkinId !== appliedSkin) void applyLiveSkin(econ.selectedSkinId);
					syncHud(true);
				}
			})
		);
	}

	return {
		slug: 'nebula-dash',
		async init(container: HTMLElement, ctx: GameShellContext, onProgress?: (pct: number) => void) {
			runFrame = guardGameCallback(frame, ctx.reportFailure);
			destroyed = false;
			activeAccount = ctx.owner;
			ranked = createRankedRun('nebula-dash', activeAccount, authState);
			notifyShell = ctx.notifyStateChange ?? null;
			onProgress?.(10);
			stateController = createNebulaAccountController(activeAccount, () => destroyed);
			save = { ...stateController.load(), muted: platformAudio.muted };
			sim.autoFire = save.autoFire;
			const initialEcon = readNebulaEconomy(save);
			appliedSkin = initialEcon.selectedSkinId;
			onProgress?.(30);
			const mounted = await mountNebulaPixiScene({
				container,
				initialSkin: appliedSkin,
				isDestroyed: () => destroyed,
				onSceneCreated: (created) => (scene = created),
				onRuntimeError: ctx.reportFailure,
				onContextLost: () => {
					pauseGame(false);
					audio.stopAllLoops();
					notifyShell?.();
				},
				onContextRestored: () => {
					scene?.render(sim, 1, 0);
					if (sim.phase === 'menu' || sim.phase === 'hangar') syncAudio();
					notifyShell?.();
				}
			});
			if (!mounted) {
				scene = null;
				return;
			}
			onProgress?.(70);
			cleanups.push(mountNebulaTheme());
			mountControls(mounted.host, mounted.scene, ctx, initialEcon.selectedFleetShip);
			onProgress?.(92);
			syncSceneHud();
			onProgress?.(100);
		},
		start: syncSceneHud,
		pause: () => pauseGame(),
		resume: () => resumeGame(),
		restart: () => restartCurrent(),
		resize: (w: number, h: number) => {
			scene?.resize(w, h);
			scene?.render(sim, 1, 0);
		},
		destroy() {
			if (destroyed) return;
			destroyed = true;
			ranked?.dispose();
			stopLoop();
			for (const fn of cleanups) fn();
			cleanups.length = 0;
			input?.destroy();
			touch?.destroy();
			hud?.destroy();
			audio.destroy();
			scene?.destroy();
			[input, touch, hud, scene] = [null, null, null, null];
		}
	};
}
