import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import { getResilientSessionStorage } from '#lib/platform/storage/json-storage.js';
import {
	buildEndlessTorqueStage,
	getTorqueStage,
	TORQUE_CAMPAIGN_STAGES
} from '#lib/games/torque-trials/game/stages.js';
import { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import type {
	TorqueInputState,
	TorqueMode,
	VehicleId
} from '#lib/games/torque-trials/game/types.js';
import {
	countTotalStars,
	createDefaultTorqueSave,
	torqueTrialsSaveDescriptor,
	type TorqueSaveV1
} from '#lib/games/torque-trials/progression/save.js';
import { buildTorqueScoreSubmission } from '#lib/games/torque-trials/progression/scores.js';
import {
	bakeTorqueSprites,
	type BakedTorqueSprites
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';
import { TorqueAudio } from '#lib/games/torque-trials/renderer/torque-audio.js';
import { TorqueCanvasRenderer } from '#lib/games/torque-trials/renderer/torque-canvas.js';
import { TorqueUi } from '#lib/games/torque-trials/renderer/torque-ui.js';

function isNightActive(): boolean {
	if (typeof document === 'undefined') return true;
	return document.documentElement.dataset.theme !== 'day';
}

function ghostKey(stageId: string): string {
	return `sq_tt_ghost_v1_${stageId}`;
}

function loadLocalGhost(stageId: string): number[] | null {
	try {
		const raw = getResilientSessionStorage()?.getItem(ghostKey(stageId));
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return null;
		return parsed.every((n) => typeof n === 'number' && Number.isFinite(n)) ? parsed : null;
	} catch {
		return null;
	}
}

function saveLocalGhost(stageId: string, samples: readonly number[]): void {
	try {
		getResilientSessionStorage()?.setItem(ghostKey(stageId), JSON.stringify(samples));
	} catch {
		// Ignore quota errors on ephemeral local ghost cache.
	}
}

export class TorqueTrialsGame implements PlayableGame {
	public readonly slug = 'torque-trials';

	private readonly sim = new TorqueTrialsSimulation(getTorqueStage(0));
	private readonly accumulator = new FixedStepAccumulator();
	private readonly audio = new TorqueAudio();
	private readonly input: TorqueInputState = { gas: false, brake: false };
	private keyGas = false;
	private keyBrake = false;
	private touchGas = false;
	private touchBrake = false;

	private rootEl: HTMLDivElement | null = null;
	private stageEl: HTMLDivElement | null = null;
	private sprites: BakedTorqueSprites | null = null;
	private renderer: TorqueCanvasRenderer | null = null;
	private ui: TorqueUi | null = null;
	private accountSave: AccountStateController<TorqueSaveV1> | null = null;
	private ranked: ReturnType<typeof createRankedRun> | null = null;
	private saveState: TorqueSaveV1 = createDefaultTorqueSave();
	private ctx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private themeObserver: MutationObserver | null = null;

	private rafId: number | null = null;
	private lastFrameMs = 0;
	private uiSyncTimer = 0;
	private currentMode: TorqueMode = 'campaign';
	private currentStageIndex = 0;
	private endlessSeed = 20261228;
	private finishHandled = false;
	private crashHandled = false;
	private listenersBound = false;
	private destroyed = false;

	private syncInput(): void {
		let gpGas = false;
		let gpBrake = false;
		if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
			const pads = navigator.getGamepads();
			for (let i = 0; i < pads.length; i += 1) {
				const p = pads[i];
				if (!p) continue;
				if ((p.buttons[7]?.value ?? 0) > 0.25 || (p.axes[0] ?? 0) > 0.4) gpGas = true;
				if ((p.buttons[6]?.value ?? 0) > 0.25 || (p.axes[0] ?? 0) < -0.4) gpBrake = true;
			}
		}
		this.input.gas = this.keyGas || this.touchGas || gpGas;
		this.input.brake = this.keyBrake || this.touchBrake || gpBrake;
	}

	private clearInputs(): void {
		this.keyGas = false;
		this.keyBrake = false;
		this.touchGas = false;
		this.touchBrake = false;
		this.input.gas = false;
		this.input.brake = false;
		this.ui?.clearPedalVisuals();
	}

	private persistSave(next: TorqueSaveV1): void {
		this.saveState = next;
		this.accountSave?.save(next);
	}

	private syncUi(): void {
		this.ui?.update(this.sim.getSnapshot(), {
			totalStars: countTotalStars(this.saveState),
			bestEndlessMeters: this.saveState.bestEndlessMeters,
			selectedVehicleId: this.saveState.selectedVehicleId,
			unlockedVehicles: this.saveState.unlockedVehicles,
			stageRecords: this.saveState.stageRecords,
			shakeEnabled: this.saveState.settings.screenShake
		});
	}

	private startStage(mode: TorqueMode, stageIndex: number): void {
		this.audio.unlock();
		this.clearInputs();
		this.currentMode = mode;
		this.currentStageIndex = stageIndex;
		this.finishHandled = false;
		this.crashHandled = false;
		this.accumulator.reset();
		const stage =
			mode === 'endless' ? buildEndlessTorqueStage(this.endlessSeed) : getTorqueStage(stageIndex);
		const ghost = mode === 'campaign' ? loadLocalGhost(stage.stageId) : null;
		this.sim.loadStage(stage, mode, this.saveState.selectedVehicleId, ghost, 'playing');
		this.renderer?.resetCamera(this.sim);
		this.uiSyncTimer = 0;
		this.audio.setPaused(false);
		this.audio.playStageBgm(stage.bgmKey);
		this.ranked?.start(mode);
		this.syncUi();
		this.startLoop();
		this.ctx?.notifyStateChange?.();
	}

	private handleStageFinish(): void {
		if (this.finishHandled) return;
		this.finishHandled = true;
		const snap = this.sim.getSnapshot();
		const prev = this.saveState.stageRecords[this.sim.stage.stageId];
		if (!prev || snap.elapsedSec < prev.bestTimeSec) {
			saveLocalGhost(this.sim.stage.stageId, this.sim.getGhostArray());
		}
		const nextRecords = { ...this.saveState.stageRecords };
		if (this.currentMode === 'campaign') {
			nextRecords[this.sim.stage.stageId] = {
				bestTimeSec: prev ? Math.min(prev.bestTimeSec, snap.elapsedSec) : snap.elapsedSec,
				stars: prev ? Math.max(prev.stars, snap.starsEarned) : snap.starsEarned
			};
		}
		this.persistSave({
			...this.saveState,
			bestEndlessMeters: Math.max(this.saveState.bestEndlessMeters, snap.meters),
			totalRuns: this.saveState.totalRuns + 1,
			stageRecords: nextRecords
		});
		if (this.ranked) {
			void this.ranked.finish(buildTorqueScoreSubmission(snap, null)).catch(() => {
				// Offline/queued failures remain non-blocking; outbox retries on reconnect.
			});
		}
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	private handleCrash(): void {
		if (this.crashHandled) return;
		this.crashHandled = true;
		if (this.currentMode === 'endless') {
			const snap = this.sim.getSnapshot();
			this.persistSave({
				...this.saveState,
				bestEndlessMeters: Math.max(this.saveState.bestEndlessMeters, snap.meters),
				totalRuns: this.saveState.totalRuns + 1
			});
			if (this.ranked && snap.elapsedSec >= 3) {
				void this.ranked.finish(buildTorqueScoreSubmission(snap, null)).catch(() => {
					// Non-blocking
				});
			}
		}
		this.syncUi();
	}

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (e.code === 'ArrowRight' || e.code === 'KeyD') {
			if (this.sim.phase === 'playing') {
				e.preventDefault();
				this.audio.unlock();
				this.keyGas = true;
			}
			return;
		}
		if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
			if (this.sim.phase === 'playing') {
				e.preventDefault();
				this.audio.unlock();
				this.keyBrake = true;
			}
			return;
		}
		if (e.repeat) return;
		if (e.code === 'KeyP' || e.code === 'Escape') {
			if (this.sim.phase === 'playing') {
				e.preventDefault();
				this.pause();
			} else if (this.sim.phase === 'paused') {
				e.preventDefault();
				this.resume();
			}
			return;
		}
		if (e.code === 'KeyR' && this.sim.phase !== 'menu') {
			e.preventDefault();
			this.restart();
		}
	};

	private readonly onKeyUp = (e: KeyboardEvent): void => {
		if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyGas = false;
		if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyBrake = false;
	};

	private readonly onBlur = (): void => {
		this.clearInputs();
		if (this.sim.phase === 'playing') this.pause();
	};

	private readonly onVisibilityChange = (): void => {
		if (document.hidden && this.sim.phase === 'playing') {
			this.clearInputs();
			this.pause();
		}
	};

	private readonly tick = (nowMs: number): void => {
		this.rafId = null;
		if (this.destroyed) return;
		const dt =
			this.lastFrameMs > 0 ? Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000)) : 0;
		this.lastFrameMs = nowMs;

		try {
			this.syncInput();
			const prevPhase = this.sim.phase;
			let alpha = 1;
			if (this.sim.phase !== 'paused') {
				const stepResult = this.accumulator.advance(dt, (fixedDt) => {
					const ev = this.sim.step(this.input, fixedDt);
					this.audio.processFrameEvents(ev, nowMs);
					if (ev.shakeMag > 0 && this.saveState.settings.screenShake) {
						this.renderer?.triggerShake(ev.shakeMag, ev.shakeDuration);
					}
					if (ev.finished) this.handleStageFinish();
					if (ev.crashed) this.handleCrash();
				});
				alpha = stepResult.alpha;
			}
			const snap = this.sim.getSnapshot();
			this.audio.syncDriveLoops(this.sim.phase === 'playing', snap.rpmRatio, snap.skidding);
			this.renderer?.render(
				this.sim,
				dt,
				this.input.gas,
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
		root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;';
		const stage = document.createElement('div');
		stage.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;';
		root.appendChild(stage);
		container.appendChild(root);
		this.rootEl = root;
		this.stageEl = stage;

		const baked = await bakeTorqueSprites(() => this.destroyed || Boolean(ctx.signal?.aborted));
		if (this.destroyed || ctx.signal?.aborted) {
			baked.dispose();
			return;
		}
		this.sprites = baked;
		onProgress?.(65);

		this.renderer = new TorqueCanvasRenderer(stage, baked);
		this.renderer.setNight(isNightActive());
		this.audio.preload();

		this.accountSave = createAccountStateController<TorqueSaveV1>(
			torqueTrialsSaveDescriptor,
			ctx.owner,
			() => !this.destroyed
		);
		this.ranked = createRankedRun(this.slug, ctx.owner, authState);
		this.saveState = this.accountSave.load();
		this.sim.loadStage(
			getTorqueStage(0),
			'campaign',
			this.saveState.selectedVehicleId,
			null,
			'menu'
		);

		this.ui = new TorqueUi(
			{
				onStartCampaign: (idx) => {
					this.audio.playUiClick();
					this.startStage('campaign', idx);
				},
				onStartEndless: () => {
					this.audio.playUiClick();
					this.endlessSeed = Date.now() & 0xfffffff || 20261228;
					this.startStage('endless', 0);
				},
				onSelectVehicle: (id: VehicleId) => {
					this.audio.playUiClick();
					this.persistSave({ ...this.saveState, selectedVehicleId: id });
					this.syncUi();
				},
				onPedalChange: (pedal, pressed) => {
					this.audio.unlock();
					if (pedal === 'gas') this.touchGas = pressed;
					else this.touchBrake = pressed;
				},
				onToggleShake: () => {
					this.audio.playUiClick();
					this.persistSave({
						...this.saveState,
						settings: {
							...this.saveState.settings,
							screenShake: !this.saveState.settings.screenShake
						}
					});
					this.syncUi();
				},
				onPause: () => this.pause(),
				onResume: () => this.resume(),
				onRespawnCheckpoint: () => {
					this.clearInputs();
					this.crashHandled = false;
					this.sim.respawnAtCheckpoint();
					this.renderer?.resetCamera(this.sim);
					this.uiSyncTimer = 0;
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
					this.clearInputs();
					this.sim.loadStage(
						getTorqueStage(0),
						'campaign',
						this.saveState.selectedVehicleId,
						null,
						'menu'
					);
					this.renderer?.resetCamera(this.sim);
					this.uiSyncTimer = 0;
					this.audio.playMenuBgm();
					this.syncUi();
					this.startLoop();
					this.ctx?.notifyStateChange?.();
				}
			},
			baked
		);
		root.appendChild(this.ui.root);

		if (typeof MutationObserver !== 'undefined') {
			this.themeObserver = new MutationObserver(() => {
				this.renderer?.setNight(isNightActive());
			});
			this.themeObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['data-theme']
			});
		}

		if (ctx.owner) {
			void this.accountSave.sync().then((synced) => {
				if (this.destroyed || !synced) return;
				this.saveState = synced;
				this.syncUi();
			});
		}

		if (!this.listenersBound) {
			this.listenersBound = true;
			window.addEventListener('keydown', this.onKeyDown, { passive: false });
			window.addEventListener('keyup', this.onKeyUp);
			window.addEventListener('blur', this.onBlur);
			document.addEventListener('visibilitychange', this.onVisibilityChange);
		}

		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () => this.sim.phase === 'playing' || this.sim.phase === 'paused',
				isPaused: () => this.sim.phase === 'paused',
				canRestart: () => this.sim.phase !== 'menu',
				isMuted: () => platformAudio.muted,
				handlesOwnShortcuts: { pause: true, restart: true },
				onPauseToggle: () => {
					if (this.sim.phase === 'paused') this.resume();
					else this.pause();
				},
				onRestart: () => this.restart(),
				onMuteToggle: () => {
					platformAudio.toggleMute();
					ctx.notifyStateChange?.();
				}
			});
		}

		onProgress?.(100);
	}

	public start(): void {
		if (this.destroyed) return;
		this.audio.playMenuBgm();
		this.syncUi();
		this.startLoop();
	}

	public pause(): void {
		if (this.destroyed || this.sim.phase !== 'playing') return;
		this.clearInputs();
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
		if (!this.destroyed) this.renderer?.refreshBounds();
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.stopLoop();
		this.clearInputs();
		if (this.listenersBound) {
			this.listenersBound = false;
			window.removeEventListener('keydown', this.onKeyDown);
			window.removeEventListener('keyup', this.onKeyUp);
			window.removeEventListener('blur', this.onBlur);
			document.removeEventListener('visibilitychange', this.onVisibilityChange);
		}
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
		this.stageEl = null;
		this.ranked?.dispose();
		this.ranked = null;
		this.accountSave = null;
		this.ctx = null;
	}
}

export function createTorqueTrialsGame(): PlayableGame {
	return new TorqueTrialsGame();
}
