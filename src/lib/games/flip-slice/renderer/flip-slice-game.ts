import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
import { createRankedRun } from '#lib/platform/progression/ranked-run.js';
import { buildEndlessStage, getCampaignStage } from '#lib/games/flip-slice/game/stages.js';
import { FlipSliceSimulation } from '#lib/games/flip-slice/game/simulation.js';
import type { BladeId, FlipSliceMode } from '#lib/games/flip-slice/game/types.js';
import {
	createDefaultFlipSliceSave,
	flipSliceSaveDescriptor,
	purchaseBladeLocal,
	type FlipSliceSaveV1
} from '#lib/games/flip-slice/progression/save.js';
import { buildFlipSliceScoreSubmission } from '#lib/games/flip-slice/progression/scores.js';
import {
	bakeFlipSliceSprites,
	type BakedFlipSliceSprites
} from '#lib/games/flip-slice/renderer/assets/svg-sprites.js';
import { FlipSliceAudio } from '#lib/games/flip-slice/renderer/flip-slice-audio.js';
import { FlipSliceCanvasRenderer } from '#lib/games/flip-slice/renderer/flip-slice-canvas.js';
import { FlipSliceUi } from '#lib/games/flip-slice/renderer/flip-slice-ui.js';

function isNightActive(): boolean {
	if (typeof document === 'undefined') return true;
	return document.documentElement.dataset.theme !== 'day';
}

export class FlipSliceGame implements PlayableGame {
	public readonly slug = 'flip-slice';

	private readonly sim = new FlipSliceSimulation(getCampaignStage(0));
	private readonly accumulator = new FixedStepAccumulator();
	private readonly audio = new FlipSliceAudio();

	private rootEl: HTMLDivElement | null = null;
	private stageEl: HTMLDivElement | null = null;
	private sprites: BakedFlipSliceSprites | null = null;
	private renderer: FlipSliceCanvasRenderer | null = null;
	private ui: FlipSliceUi | null = null;
	private accountSave: AccountStateController<FlipSliceSaveV1> | null = null;
	private ranked: ReturnType<typeof createRankedRun> | null = null;
	private saveState: FlipSliceSaveV1 = createDefaultFlipSliceSave();
	private ctx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private themeObserver: MutationObserver | null = null;

	private rafId: number | null = null;
	private lastFrameMs = 0;
	private uiSyncTimer = 0;
	private currentMode: FlipSliceMode = 'campaign';
	private currentStageIndex = 0;
	private endlessSeed = 20261228;
	private endlessRunIdx = 0;
	private stageClearedHandled = false;
	private listenersBound = false;
	private destroyed = false;

	private persistSave(next: FlipSliceSaveV1): void {
		this.saveState = next;
		this.accountSave?.save(next);
	}

	private syncUi(): void {
		this.ui?.update(this.sim.getSnapshot(), {
			coins: this.saveState.coins,
			highestStage: this.saveState.highestStage,
			bestScore: this.saveState.bestScore,
			equippedBlade: this.saveState.equippedBlade,
			unlockedBlades: this.saveState.unlockedBlades,
			shakeEnabled: this.saveState.settings.screenShake
		});
	}

	private startStage(mode: FlipSliceMode, stageIndex: number): void {
		this.audio.unlock();
		this.currentMode = mode;
		this.currentStageIndex = stageIndex;
		this.stageClearedHandled = false;
		this.accumulator.reset();
		const stage =
			mode === 'endless'
				? buildEndlessStage(this.endlessSeed, stageIndex)
				: getCampaignStage(stageIndex);
		this.sim.loadStage(
			stage,
			mode,
			this.saveState.equippedBlade,
			this.endlessSeed + stageIndex * 31,
			'playing'
		);
		this.renderer?.resetCamera(this.sim);
		this.uiSyncTimer = 0;
		this.audio.setPaused(false);
		this.audio.syncGameplayBgm(false);
		this.ranked?.start(mode);
		this.syncUi();
		this.startLoop();
		this.ctx?.notifyStateChange?.();
	}

	private handleStageClear(): void {
		if (this.stageClearedHandled) return;
		this.stageClearedHandled = true;
		const snap = this.sim.getSnapshot();
		const nextHighest =
			this.currentMode === 'campaign'
				? Math.max(this.saveState.highestStage, Math.min(11, this.currentStageIndex + 1))
				: this.saveState.highestStage;
		this.persistSave({
			...this.saveState,
			coins: this.saveState.coins + snap.coinsRun,
			highestStage: nextHighest,
			bestScore: Math.max(this.saveState.bestScore, snap.score),
			totalRuns: this.saveState.totalRuns + 1
		});
		if (this.ranked) {
			const submission = buildFlipSliceScoreSubmission(snap, null);
			void this.ranked.finish(submission).catch(() => {
				// Queued/offline failures stay silent inside gameplay; outbox retries on reconnect.
			});
		}
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	private readonly onPointerDown = (e: PointerEvent): void => {
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		this.audio.unlock();
		if (this.sim.phase === 'playing') {
			e.preventDefault();
			this.sim.requestFlip();
		}
	};

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (e.repeat) return;
		if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
			if (this.sim.phase === 'playing') {
				e.preventDefault();
				this.audio.unlock();
				this.sim.requestFlip();
			}
			return;
		}
		if (e.code === 'KeyP' || e.code === 'Escape') {
			if (this.sim.phase === 'playing' || this.sim.phase === 'finish_slowmo') {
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

	private readonly onBlur = (): void => {
		this.sim.blade.tapBufferTimer = 0;
		if (this.sim.phase === 'playing') this.pause();
	};

	private readonly onVisibilityChange = (): void => {
		if (document.hidden && (this.sim.phase === 'playing' || this.sim.phase === 'finish_slowmo')) {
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
			const prevPhase = this.sim.phase;
			let alpha = 1;
			if (this.sim.phase !== 'paused') {
				const stepResult = this.accumulator.advance(dt, (fixedDt) => {
					const ev = this.sim.step(fixedDt);
					this.audio.processFrameEvents(ev, this.sim.feverActive);
					if (ev.shakeMag > 0 && this.saveState.settings.screenShake) {
						this.renderer?.triggerShake(ev.shakeMag, ev.shakeDuration);
					}
					if (this.sim.phase === 'stage_clear') {
						this.handleStageClear();
					}
				});
				alpha = stepResult.alpha;
			}
			this.renderer?.render(this.sim, dt, this.saveState.settings.screenShake, alpha);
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

		const baked = await bakeFlipSliceSprites(() => this.destroyed || Boolean(ctx.signal?.aborted));
		if (this.destroyed || ctx.signal?.aborted) {
			baked.dispose();
			return;
		}
		this.sprites = baked;
		onProgress?.(65);

		this.renderer = new FlipSliceCanvasRenderer(stage, baked);
		this.renderer.setNight(isNightActive());
		this.audio.preload();

		this.accountSave = createAccountStateController<FlipSliceSaveV1>(
			flipSliceSaveDescriptor,
			ctx.owner,
			() => !this.destroyed
		);
		this.ranked = createRankedRun(this.slug, ctx.owner, authState);
		this.saveState = this.accountSave.load();
		this.sim.loadStage(
			getCampaignStage(0),
			'campaign',
			this.saveState.equippedBlade,
			this.endlessSeed,
			'menu'
		);

		this.ui = new FlipSliceUi(
			{
				onStartCampaign: (idx) => {
					this.audio.playUiClick();
					this.startStage('campaign', idx);
				},
				onStartEndless: () => {
					this.audio.playUiClick();
					this.endlessRunIdx = 0;
					this.startStage('endless', 0);
				},
				onEquipBlade: (id: BladeId) => {
					if (!this.saveState.unlockedBlades.includes(id)) return;
					this.audio.playEquipBlade();
					this.persistSave({ ...this.saveState, equippedBlade: id });
					this.syncUi();
				},
				onBuyBlade: (id: BladeId) => {
					const next = purchaseBladeLocal(this.saveState, id);
					if (!next) return;
					this.audio.playEquipBlade();
					this.persistSave(next);
					this.syncUi();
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
				onRetry: () => this.restart(),
				onNextStage: () => {
					this.audio.playUiClick();
					if (this.currentMode === 'endless') {
						this.endlessRunIdx += 1;
						this.startStage('endless', this.endlessRunIdx);
					} else {
						this.startStage('campaign', Math.min(11, this.currentStageIndex + 1));
					}
				},
				onReturnMenu: () => {
					this.audio.playUiClick();
					this.sim.loadStage(
						getCampaignStage(0),
						'campaign',
						this.saveState.equippedBlade,
						this.endlessSeed,
						'menu'
					);
					this.renderer?.resetCamera(this.sim);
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
			stage.addEventListener('pointerdown', this.onPointerDown);
			window.addEventListener('keydown', this.onKeyDown, { passive: false });
			window.addEventListener('blur', this.onBlur);
			document.addEventListener('visibilitychange', this.onVisibilityChange);
		}

		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () =>
					this.sim.phase === 'playing' ||
					this.sim.phase === 'finish_slowmo' ||
					this.sim.phase === 'paused',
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
		if (this.destroyed || (this.sim.phase !== 'playing' && this.sim.phase !== 'finish_slowmo')) {
			return;
		}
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
		if (this.listenersBound) {
			this.listenersBound = false;
			this.stageEl?.removeEventListener('pointerdown', this.onPointerDown);
			window.removeEventListener('keydown', this.onKeyDown);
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

export function createFlipSliceGame(): PlayableGame {
	return new FlipSliceGame();
}
