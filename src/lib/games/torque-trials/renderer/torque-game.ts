import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';
import { applyRunRewardToWallet } from '#lib/platform/progression/economy.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import {
	buildEndlessTorqueStage,
	getTorqueStage,
	TORQUE_CAMPAIGN_STAGES
} from '#lib/games/torque-trials/game/stages.js';
import { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { computePartModifiers } from '#lib/games/torque-trials/game/tuning-parts.js';
import type {
	TorqueMode,
	TorqueTouchMode,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import { VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';
import {
	countTotalStars,
	createDefaultTorqueSave,
	torqueTrialsSaveDescriptor,
	type TorqueSaveData
} from '#lib/games/torque-trials/progression/save.js';
import { buildTorqueScoreSubmission } from '#lib/games/torque-trials/progression/scores.js';
import {
	bakeTorqueSprites,
	type BakedTorqueSprites
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';
import { TorqueAudio } from '#lib/games/torque-trials/renderer/torque-audio.js';
import { TorqueCanvasRenderer } from '#lib/games/torque-trials/renderer/torque-canvas.js';
import { TorqueEconomyController } from '#lib/games/torque-trials/renderer/torque-economy-ctrl.js';
import {
	loadTorqueGhost,
	saveTorqueGhost
} from '#lib/games/torque-trials/renderer/torque-ghost.js';
import { TorqueInputController } from '#lib/games/torque-trials/renderer/torque-input.js';
import { TorqueUi } from '#lib/games/torque-trials/renderer/torque-ui.js';

function isNightActive(): boolean {
	return typeof document === 'undefined' || document.documentElement.dataset.theme !== 'day';
}

function prefersReducedMotion(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

const TOUCH_MODE_CYCLE: readonly TorqueTouchMode[] = ['auto', 'always', 'off'];

export class TorqueTrialsGame implements PlayableGame {
	public readonly slug = 'torque-trials';
	private readonly sim = new TorqueTrialsSimulation(getTorqueStage(0));
	private readonly accumulator = new FixedStepAccumulator();
	private readonly audio = new TorqueAudio();
	private readonly inputCtrl: TorqueInputController;
	private readonly economy: TorqueEconomyController;

	private rootEl: HTMLDivElement | null = null;
	private sprites: BakedTorqueSprites | null = null;
	private renderer: TorqueCanvasRenderer | null = null;
	private ui: TorqueUi | null = null;
	private accountSave: AccountStateController<TorqueSaveData> | null = null;
	private ranked: ReturnType<typeof createRankedRun> | null = null;
	private saveState: TorqueSaveData = createDefaultTorqueSave();
	private ctx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private themeObserver: MutationObserver | null = null;

	private rafId: number | null = null;
	private lastFrameMs = 0;
	private uiSyncTimer = 0;
	private runGen = 0;
	private currentMode: TorqueMode = 'campaign';
	private currentStageIndex = 0;
	private endlessSeed = 20261228;
	private endHandled = false;
	private touchSeen = false;
	private purchaseStatus: string | null = null;
	private destroyed = false;

	constructor() {
		this.economy = new TorqueEconomyController({
			slug: this.slug,
			getOwner: () => this.ctx?.owner ?? null,
			isAlive: () => !this.destroyed,
			getSave: () => this.saveState,
			commitSave: (next, persist) => {
				this.saveState = next;
				if (persist) this.accountSave?.save(next);
				this.applyRuntimeSettings();
				this.syncUi();
			},
			setStatus: (msg) => {
				this.purchaseStatus = msg;
				this.syncUi();
			},
			onPurchased: () => this.audio.playUpgradeBuy()
		});
		this.inputCtrl = new TorqueInputController({
			getPhase: () => this.sim.phase,
			onFirstGesture: () => this.audio.unlock(),
			onTouchDetected: () => {
				if (!this.touchSeen) {
					this.touchSeen = true;
					this.syncUi();
				}
			},
			onPauseToggle: () => {
				if (this.sim.phase === 'paused') this.resume();
				else this.pause();
			},
			onRestart: () => this.restart(),
			onBlurOrHide: () => {
				this.ui?.clearPedalVisuals();
				if (this.sim.phase === 'playing') this.pause();
			}
		});
	}

	private applyRuntimeSettings(): void {
		const s = this.saveState.settings;
		this.audio.setMusicVolume(s.musicVol);
		this.audio.setSfxVolume(s.sfxVol);
		this.audio.setHapticsEnabled(s.haptics);
		this.renderer?.setShowGhost(s.showGhost);
		this.sim.enableGameOverTransition = !prefersReducedMotion();
		this.sim.enableStartBoost = true;
	}

	private persistSave(next: TorqueSaveData): void {
		this.saveState = next;
		this.accountSave?.save(next);
		this.applyRuntimeSettings();
	}

	private syncUi(): void {
		const s = this.saveState;
		this.ui?.update(this.sim.getSnapshot(), {
			coins: s.wallet.coins,
			gems: s.gems,
			totalStars: countTotalStars(s),
			bestEndlessMeters: s.bestEndlessMeters,
			selectedVehicleId: s.selectedVehicleId,
			unlockedVehicles: s.unlockedVehicles,
			upgrades: s.upgrades,
			ownedParts: s.ownedParts,
			equippedParts: s.equippedParts,
			ownedPaints: s.ownedPaints,
			selectedPaints: s.selectedPaints,
			stageRecords: s.stageRecords,
			settings: s.settings,
			shakeEnabled: s.settings.screenShake,
			touchMode: s.settings.touchMode,
			touchSeen: this.touchSeen,
			purchaseStatus: this.purchaseStatus
		});
	}

	private isStageUnlocked(index: number): boolean {
		if (index <= 0) return true;
		const prev = TORQUE_CAMPAIGN_STAGES[index - 1];
		return Boolean(prev && (this.saveState.stageRecords[prev.stageId]?.stars ?? 0) >= 1);
	}

	private startStage(mode: TorqueMode, stageIndex: number): void {
		const safeIndex =
			mode === 'campaign' && !this.isStageUnlocked(stageIndex) ? 0 : Math.max(0, stageIndex);
		if (mode === 'campaign' && !this.isStageUnlocked(stageIndex)) {
			this.purchaseStatus = `Clear Stage ${stageIndex} to unlock that course.`;
			this.syncUi();
			return;
		}
		const activeVehicle: VehicleId = this.saveState.unlockedVehicles.includes(
			this.saveState.selectedVehicleId
		)
			? this.saveState.selectedVehicleId
			: 'buggy_mk1';
		this.audio.unlock();
		this.audio.resetCountdown();
		this.inputCtrl.clear();
		this.ui?.clearPedalVisuals();
		this.currentMode = mode;
		this.currentStageIndex = safeIndex;
		this.endHandled = false;
		this.purchaseStatus = null;
		this.accumulator.reset();
		const gen = ++this.runGen;
		const stage =
			mode === 'endless' ? buildEndlessTorqueStage(this.endlessSeed) : getTorqueStage(safeIndex);
		const mods = computePartModifiers(this.saveState.equippedParts);
		this.sim.rollcageActive = mods.hasRollcage;
		this.sim.wingsEquipped = mods.hasWings;
		this.applyRuntimeSettings();
		this.sim.loadStage(
			stage,
			mode,
			activeVehicle,
			null,
			'playing',
			this.saveState.upgrades[activeVehicle],
			mode === 'endless' ? this.saveState.bestEndlessMeters : 0
		);
		this.renderer?.resetCamera(this.sim);
		this.uiSyncTimer = 0;
		this.audio.setPaused(false);
		this.audio.playStageBgm(stage.bgmKey);
		this.ranked?.start(mode);
		if (mode === 'campaign') {
			void loadTorqueGhost(this.ctx?.owner ?? null, stage.stageId).then((ghost) => {
				if (this.destroyed || this.runGen !== gen || !ghost) return;
				this.sim.ghostPlayback = ghost;
			});
		}
		this.syncUi();
		this.startLoop();
		this.ctx?.notifyStateChange?.();
	}

	private finalizeRun(outcome: 'finished' | 'crashed' | 'out_of_fuel'): void {
		if (this.endHandled) return;
		this.endHandled = true;
		const snap = this.sim.getSnapshot();
		const owner = this.ctx?.owner ?? null;
		const prevRec = this.saveState.stageRecords[this.sim.stage.stageId];
		const nextRecords = { ...this.saveState.stageRecords };
		if (outcome === 'finished' && this.currentMode === 'campaign') {
			if (!prevRec || snap.elapsedSec < prevRec.bestTimeSec) {
				void saveTorqueGhost(
					owner,
					this.sim.stage.stageId,
					snap.elapsedSec,
					this.sim.getGhostArray()
				);
			}
			nextRecords[this.sim.stage.stageId] = {
				bestTimeSec: prevRec ? Math.min(prevRec.bestTimeSec, snap.elapsedSec) : snap.elapsedSec,
				stars: prevRec ? Math.max(prevRec.stars, snap.starsEarned) : snap.starsEarned
			};
		}
		const nextWallet = owner
			? this.saveState.wallet
			: applyRunRewardToWallet(this.saveState.wallet, {
					xpDelta: Math.max(15, snap.starsEarned * 50 + Math.floor(snap.meters / 5)),
					coinsDelta: Math.max(0, snap.coins)
				}).wallet;
		this.persistSave({
			...this.saveState,
			wallet: nextWallet,
			gems: owner ? this.saveState.gems : this.saveState.gems + snap.gems,
			bestEndlessMeters: Math.max(this.saveState.bestEndlessMeters, snap.meters),
			totalRuns: this.saveState.totalRuns + 1,
			stageRecords: nextRecords
		});
		if (this.ranked && (outcome === 'finished' || snap.elapsedSec >= 3)) {
			void this.ranked
				.finish(buildTorqueScoreSubmission(snap, null))
				.then(() => {
					if (!this.destroyed && owner) {
						void this.accountSave?.sync().then((synced) => {
							if (!this.destroyed && synced) {
								this.saveState = synced;
								this.syncUi();
							}
						});
					}
				})
				.catch(() => {
					// Offline queue handles retries cleanly.
				});
		}
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	private readonly tick = (nowMs: number): void => {
		this.rafId = null;
		if (this.destroyed) return;
		const dt =
			this.lastFrameMs > 0 ? Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000)) : 0;
		this.lastFrameMs = nowMs;
		try {
			this.inputCtrl.poll();
			if (
				this.sim.phase === 'game_over_transition' &&
				(this.inputCtrl.state.gas || this.inputCtrl.state.brake)
			) {
				this.sim.skipGameOverTransition();
			}
			const prevPhase = this.sim.phase;
			let alpha = 1;
			if (this.sim.phase !== 'paused') {
				alpha = this.accumulator.advance(dt, (fixedDt) => {
					const ev = this.sim.step(this.inputCtrl.state, fixedDt);
					this.audio.processFrameEvents(ev, nowMs);
					if (ev.shakeMag > 0 && this.saveState.settings.screenShake) {
						this.renderer?.triggerShake(ev.shakeMag, ev.shakeDuration);
					}
					if (ev.finished) this.finalizeRun('finished');
					if (ev.crashed) this.finalizeRun('crashed');
					if (ev.outOfFuel) this.finalizeRun('out_of_fuel');
				}).alpha;
			}
			const snap = this.sim.getSnapshot();
			if (this.sim.phase === 'playing') {
				this.ui?.syncPedalPressed(this.inputCtrl.state.gas, this.inputCtrl.state.brake);
				if (
					snap.outOfFuelCountdownSec !== null &&
					snap.outOfFuelCountdownSec <= 3 &&
					snap.outOfFuelCountdownSec > 0
				) {
					this.audio.playCountdownTick(snap.outOfFuelCountdownSec);
				}
			}
			this.audio.syncDriveLoops(
				this.sim.phase === 'playing',
				snap.rpmRatio,
				snap.skidding,
				this.inputCtrl.state.gas,
				snap.activePowerups.turbo > 0,
				snap.lowFuel,
				nowMs
			);
			this.renderer?.render(
				this.sim,
				dt,
				this.inputCtrl.state.gas,
				this.saveState.settings.screenShake,
				alpha
			);
			this.uiSyncTimer += dt;
			if (this.sim.phase !== prevPhase || this.uiSyncTimer >= 0.05) {
				this.uiSyncTimer = 0;
				this.syncUi();
			}
		} catch (err) {
			this.ctx?.reportFailure?.(err);
			return;
		}
		if (this.sim.phase !== 'paused') this.scheduleLoop();
	};

	private startLoop(): void {
		if (this.rafId !== null || this.destroyed) return;
		this.lastFrameMs = 0;
		this.rafId = requestAnimationFrame(this.tick);
	}

	private scheduleLoop(): void {
		if (this.rafId !== null || this.destroyed) return;
		this.rafId = requestAnimationFrame(this.tick);
	}

	private stopLoop(): void {
		if (this.rafId !== null) {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
	}

	public async init(
		container: HTMLElement,
		ctx: GameShellContext,
		onProgress?: (pct: number) => void
	): Promise<void> {
		this.ctx = ctx;
		onProgress?.(20);
		const root = document.createElement('div');
		root.style.cssText =
			'position:relative;width:100%;height:100%;overflow:hidden;user-select:none;';
		const stage = document.createElement('div');
		stage.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;';
		root.appendChild(stage);
		container.appendChild(root);
		this.rootEl = root;
		const baked = await bakeTorqueSprites(() => this.destroyed || Boolean(ctx.signal?.aborted));
		if (this.destroyed || ctx.signal?.aborted) {
			baked.dispose();
			return;
		}
		this.sprites = baked;
		onProgress?.(65);
		this.renderer = new TorqueCanvasRenderer(stage, baked);
		this.renderer.setNight(isNightActive());
		this.renderer.setReducedMotion(prefersReducedMotion());
		this.audio.preload();
		this.accountSave = createAccountStateController<TorqueSaveData>(
			torqueTrialsSaveDescriptor,
			ctx.owner,
			() => !this.destroyed
		);
		this.ranked = createRankedRun(this.slug, ctx.owner, authState);
		this.saveState = this.accountSave.load();
		this.applyRuntimeSettings();
		this.sim.loadStage(
			getTorqueStage(0),
			'campaign',
			this.saveState.selectedVehicleId,
			null,
			'menu',
			this.saveState.upgrades[this.saveState.selectedVehicleId]
		);
		this.ui = new TorqueUi(this.buildUiCallbacks(), baked);
		root.appendChild(this.ui.root);
		this.inputCtrl.attach(stage);
		if (typeof MutationObserver !== 'undefined') {
			this.themeObserver = new MutationObserver(() => this.renderer?.setNight(isNightActive()));
			this.themeObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['data-theme']
			});
		}
		if (ctx.owner) {
			void this.accountSave.sync().then((synced) => {
				if (!this.destroyed && synced) {
					this.saveState = synced;
					this.applyRuntimeSettings();
					this.syncUi();
				}
			});
		}
		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () => this.sim.phase === 'playing' || this.sim.phase === 'paused',
				isPaused: () => this.sim.phase === 'paused',
				canRestart: () => this.sim.phase !== 'menu',
				isMuted: () => platformAudio.muted,
				handlesOwnShortcuts: { pause: true, restart: true },
				onPauseToggle: () => (this.sim.phase === 'paused' ? this.resume() : this.pause()),
				onRestart: () => this.restart(),
				onMuteToggle: () => {
					platformAudio.toggleMute();
					ctx.notifyStateChange?.();
				}
			});
		}
		onProgress?.(100);
	}

	private buildUiCallbacks() {
		const updateSetting = (patch: Partial<TorqueSaveData['settings']>) => {
			this.audio.playUiClick();
			this.persistSave({ ...this.saveState, settings: { ...this.saveState.settings, ...patch } });
			this.syncUi();
		};
		return {
			onStartCampaign: (idx: number) => {
				this.audio.playUiClick();
				this.startStage('campaign', idx);
			},
			onStartEndless: () => {
				this.audio.playUiClick();
				this.endlessSeed = Date.now() & 0xfffffff || 20261228;
				this.startStage('endless', 0);
			},
			onSelectVehicle: (id: VehicleId) => {
				if (!this.saveState.unlockedVehicles.includes(id)) {
					this.purchaseStatus = `${VEHICLE_PROFILES[id].name} is locked. Earn ${VEHICLE_PROFILES[id].unlockStars}★ or unlock with coins.`;
					this.syncUi();
					return;
				}
				this.audio.playUiClick();
				this.purchaseStatus = null;
				this.persistSave({ ...this.saveState, selectedVehicleId: id });
				this.syncUi();
			},
			onBuyVehicle: (id: VehicleId) => this.economy.buyVehicle(id),
			onBuyUpgrade: (vid: VehicleId, key: Parameters<TorqueEconomyController['buyUpgrade']>[1]) =>
				this.economy.buyUpgrade(vid, key),
			onBuyPart: (pid: Parameters<TorqueEconomyController['buyPart']>[0]) =>
				this.economy.buyPart(pid),
			onTogglePart: (pid: Parameters<TorqueEconomyController['togglePart']>[0]) =>
				this.economy.togglePart(pid),
			onBuyPaint: (pid: Parameters<TorqueEconomyController['buyPaint']>[0]) =>
				this.economy.buyPaint(pid),
			onSelectPaint: (vid: VehicleId, pid: Parameters<TorqueEconomyController['selectPaint']>[1]) =>
				this.economy.selectPaint(vid, pid),
			onPedalChange: (pedal: 'gas' | 'brake', pressed: boolean) => {
				this.audio.unlock();
				this.inputCtrl.setTouchPedal(pedal, pressed);
			},
			onMusicVol: (musicVol: number) => updateSetting({ musicVol }),
			onSfxVol: (sfxVol: number) => updateSetting({ sfxVol }),
			onToggleShake: () => updateSetting({ screenShake: !this.saveState.settings.screenShake }),
			onToggleHaptics: () => updateSetting({ haptics: !this.saveState.settings.haptics }),
			onToggleGhost: () => updateSetting({ showGhost: !this.saveState.settings.showGhost }),
			onCycleTouchMode: () => {
				const idx = TOUCH_MODE_CYCLE.indexOf(this.saveState.settings.touchMode);
				updateSetting({ touchMode: TOUCH_MODE_CYCLE[(idx + 1) % TOUCH_MODE_CYCLE.length] });
			},
			onPause: () => this.pause(),
			onResume: () => this.resume(),
			onRespawnCheckpoint: () => {
				this.inputCtrl.clear();
				this.endHandled = false;
				this.sim.respawnAtCheckpoint();
				this.renderer?.resetCamera(this.sim);
				this.audio.setPaused(false);
				this.syncUi();
				this.startLoop();
			},
			onRetry: () => this.restart(),
			onNextStage: () => {
				this.audio.playUiClick();
				this.startStage(
					'campaign',
					Math.min(TORQUE_CAMPAIGN_STAGES.length - 1, this.currentStageIndex + 1)
				);
			},
			onReturnMenu: () => {
				this.audio.playUiClick();
				this.inputCtrl.clear();
				this.purchaseStatus = null;
				this.sim.loadStage(
					getTorqueStage(0),
					'campaign',
					this.saveState.selectedVehicleId,
					null,
					'menu',
					this.saveState.upgrades[this.saveState.selectedVehicleId]
				);
				this.renderer?.resetCamera(this.sim);
				this.audio.playMenuBgm();
				this.syncUi();
				this.startLoop();
				this.ctx?.notifyStateChange?.();
			}
		};
	}

	public start(): void {
		if (this.destroyed) return;
		this.audio.playMenuBgm();
		this.syncUi();
		this.startLoop();
	}

	public pause(): void {
		if (this.destroyed || this.sim.phase !== 'playing') return;
		this.inputCtrl.clear();
		this.ui?.clearPedalVisuals();
		this.sim.setPaused(true);
		this.stopLoop();
		this.audio.setPaused(true);
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	public resume(): void {
		if (this.destroyed || this.sim.phase !== 'paused') return;
		this.sim.setPaused(false);
		this.accumulator.reset();
		this.audio.setPaused(false);
		this.syncUi();
		this.startLoop();
		this.ctx?.notifyStateChange?.();
	}

	public restart(): void {
		this.startStage(this.currentMode, this.currentStageIndex);
	}

	public resize(): void {
		if (this.destroyed) return;
		try {
			this.renderer?.refreshBounds();
			this.syncUi();
		} catch (err) {
			this.ctx?.reportFailure?.(err);
		}
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.runGen += 1;
		this.stopLoop();
		this.inputCtrl.detach();
		this.themeObserver?.disconnect();
		this.themeObserver = null;
		this.unregisterBridge?.();
		this.unregisterBridge = null;
		this.audio.destroy();
		this.ui?.destroy();
		this.ui = null;
		this.renderer?.dispose();
		this.renderer = null;
		this.sprites?.dispose();
		this.sprites = null;
		this.rootEl?.remove();
		this.rootEl = null;
		this.ranked?.dispose();
		this.ranked = null;
		this.accountSave = null;
		this.ctx = null;
	}
}

export function createTorqueTrialsGame(): PlayableGame {
	return new TorqueTrialsGame();
}
