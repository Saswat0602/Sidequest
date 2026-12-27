import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
import { StackTowerAudio } from '#lib/games/stack-tower/audio/stack-audio.js';
import { StackTowerSimulation } from '#lib/games/stack-tower/game/simulation.js';
import type { StackPaletteId, StackTowerMode } from '#lib/games/stack-tower/game/types.js';
import {
	createDefaultStackTowerSave,
	stackTowerSaveDescriptor,
	type StackTowerSaveData
} from '#lib/games/stack-tower/progression/save.js';
import { StackTowerScene } from '#lib/games/stack-tower/renderer/stack-scene.js';
import { StackTowerUi } from '#lib/games/stack-tower/renderer/stack-ui.js';

function isNightThemeActive(): boolean {
	if (typeof document === 'undefined') return true;
	return document.documentElement.dataset.theme !== 'day';
}

export class StackTowerGame implements PlayableGame {
	public readonly slug = 'stack-tower';

	private readonly sim = new StackTowerSimulation();
	private readonly accumulator = new FixedStepAccumulator();
	private readonly audio = new StackTowerAudio();

	private rootEl: HTMLDivElement | null = null;
	private stageEl: HTMLDivElement | null = null;
	private scene: StackTowerScene | null = null;
	private ui: StackTowerUi | null = null;
	private accountSave: AccountStateController<StackTowerSaveData> | null = null;
	private saveState: StackTowerSaveData = createDefaultStackTowerSave();
	private ctx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private themeObserver: MutationObserver | null = null;

	private rafId: number | null = null;
	private lastFrameMs = 0;
	private listenersBound = false;
	private isNewBest = false;
	private resultShownAtMs = 0;
	private destroyed = false;

	private getBestHeightForMode(mode: StackTowerMode): number {
		return mode === 'rush' ? this.saveState.bestHeightRush : this.saveState.bestHeightClassic;
	}

	private persistSave(next: StackTowerSaveData): void {
		this.saveState = next;
		this.accountSave?.save(next);
	}

	private finishRun(): void {
		const snap = this.sim.getSnapshot();
		const prevBest = this.getBestHeightForMode(snap.mode);
		this.isNewBest = snap.height > prevBest;
		const next: StackTowerSaveData = {
			...this.saveState,
			bestHeightClassic:
				snap.mode === 'classic'
					? Math.max(this.saveState.bestHeightClassic, snap.height)
					: this.saveState.bestHeightClassic,
			bestScoreClassic:
				snap.mode === 'classic'
					? Math.max(this.saveState.bestScoreClassic, snap.score)
					: this.saveState.bestScoreClassic,
			bestHeightRush:
				snap.mode === 'rush'
					? Math.max(this.saveState.bestHeightRush, snap.height)
					: this.saveState.bestHeightRush,
			bestScoreRush:
				snap.mode === 'rush'
					? Math.max(this.saveState.bestScoreRush, snap.score)
					: this.saveState.bestScoreRush,
			bestCombo: Math.max(this.saveState.bestCombo, snap.maxCombo),
			totalFloors: this.saveState.totalFloors + snap.height,
			totalPerfects: this.saveState.totalPerfects + snap.perfectCount,
			totalGames: this.saveState.totalGames + 1
		};
		this.persistSave(next);
		this.resultShownAtMs = performance.now();
		this.audio.playGameOver();
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	private handleDrop(): void {
		if (this.destroyed) return;
		this.audio.unlock();
		if (this.sim.phase !== 'playing') return;

		const ev = this.sim.drop();
		if (ev.missed) {
			this.scene?.triggerShake(0.32, 0.24);
			this.finishRun();
			return;
		}
		if (!ev.placed) return;

		if (ev.perfect) {
			const top = this.sim.stack[this.sim.stack.length - 1];
			this.scene?.triggerPerfectHalo(top.x, top.level, top.z, top.w, top.d, ev.combo);
			this.audio.playPerfect(ev.combo);
			if (ev.enteredFever) this.audio.playFever();
			if (ev.expanded) this.audio.playExpand();
		} else {
			this.scene?.triggerShake(0.08, 0.1);
			this.audio.playDrop();
			this.audio.playSlice();
		}
		if (ev.milestone10) this.audio.playMilestone();
		if (ev.dangerThin) this.audio.playDangerThin();
		if (ev.passedBest) this.audio.playNewRecord();
		this.audio.syncGameplayBgm(this.sim.height, this.sim.feverActive);
		this.syncUi();
	}

	private startRun(mode: StackTowerMode): void {
		this.audio.unlock();
		this.isNewBest = false;
		this.accumulator.reset();
		this.sim.reset(
			mode,
			this.saveState.settings.paletteId,
			this.getBestHeightForMode(mode),
			'playing'
		);
		this.scene?.resetCamera(this.sim);
		this.audio.setPaused(false);
		this.audio.playStart();
		this.audio.syncGameplayBgm(0, false);
		this.syncUi();
		this.scheduleLoop();
		this.ctx?.notifyStateChange?.();
	}

	private openTitle(): void {
		this.sim.reset(
			this.sim.mode,
			this.saveState.settings.paletteId,
			this.getBestHeightForMode(this.sim.mode),
			'title'
		);
		this.isNewBest = false;
		this.scene?.resetCamera(this.sim);
		this.audio.setPaused(false);
		this.audio.playMenuBgm();
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	private syncUi(): void {
		const snap = this.sim.getSnapshot();
		this.ui?.update(
			snap,
			this.getBestHeightForMode(snap.mode),
			this.saveState.settings.shakeEnabled,
			this.isNewBest
		);
	}

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (e.repeat) return;
		if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
			if (this.sim.phase === 'playing') {
				e.preventDefault();
				this.handleDrop();
			} else if (this.sim.phase === 'game_over' && performance.now() - this.resultShownAtMs > 260) {
				e.preventDefault();
				this.startRun(this.sim.mode);
			}
			return;
		}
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
		if (e.code === 'KeyR' && (this.sim.phase === 'game_over' || this.sim.phase === 'paused')) {
			e.preventDefault();
			this.startRun(this.sim.mode);
		}
	};

	private readonly onPointerDown = (e: PointerEvent): void => {
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		if (this.sim.phase === 'playing') {
			e.preventDefault();
			this.handleDrop();
		}
	};

	private readonly onBlur = (): void => {
		if (this.sim.phase === 'playing') this.pause();
	};

	private readonly onVisibilityChange = (): void => {
		if (document.hidden && this.sim.phase === 'playing') this.pause();
	};

	private readonly tick = (nowMs: number): void => {
		this.rafId = null;
		if (this.destroyed) return;
		const dt = this.lastFrameMs > 0 ? (nowMs - this.lastFrameMs) / 1000 : 1 / 60;
		this.lastFrameMs = nowMs;

		const clampedDt = Math.min(0.05, Math.max(0, dt));
		try {
			if (this.sim.phase === 'playing') {
				let expired = false;
				this.accumulator.advance(clampedDt, (fixedDt) => {
					if (this.sim.step(fixedDt)) expired = true;
				});
				if (expired) {
					this.finishRun();
				} else if (this.sim.mode === 'rush') {
					this.syncUi();
				}
			} else if (this.sim.phase === 'game_over') {
				this.sim.step(clampedDt);
			}
			this.scene?.render(this.sim, clampedDt, this.saveState.settings.shakeEnabled);
		} catch (err) {
			this.ctx?.reportFailure?.(err);
			return;
		}

		if (this.sim.phase !== 'paused') {
			this.scheduleLoop();
		}
	};

	private scheduleLoop(): void {
		if (this.rafId !== null || this.destroyed) return;
		this.lastFrameMs = performance.now();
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
		root.className = 'st-root';
		const stage = document.createElement('div');
		stage.className = 'st-stage';
		root.appendChild(stage);
		container.appendChild(root);
		this.rootEl = root;
		this.stageEl = stage;

		const scene = new StackTowerScene(stage, {
			onContextLost: () => {
				if (this.sim.phase === 'playing') this.pause();
			}
		});
		this.scene = scene;
		if (!scene.init()) {
			scene.dispose();
			this.scene = null;
			root.remove();
			this.rootEl = null;
			this.stageEl = null;
			ctx.reportFailure?.(new Error('WebGL unavailable for Stack Tower 3D'));
			return;
		}

		this.accountSave = createAccountStateController<StackTowerSaveData>(
			stackTowerSaveDescriptor,
			ctx.owner,
			() => !this.destroyed
		);
		this.saveState = this.accountSave.load();
		this.sim.reset(
			'classic',
			this.saveState.settings.paletteId,
			this.saveState.bestHeightClassic,
			'title'
		);
		scene.setTheme(this.saveState.settings.paletteId, isNightThemeActive());

		this.ui = new StackTowerUi({
			onStart: (mode) => this.startRun(mode),
			onSelectMode: (mode) => {
				this.sim.mode = mode;
				this.syncUi();
			},
			onSelectPalette: (paletteId: StackPaletteId) => {
				this.sim.setPalette(paletteId);
				this.persistSave({
					...this.saveState,
					settings: { ...this.saveState.settings, paletteId }
				});
				this.scene?.setTheme(paletteId, isNightThemeActive());
				this.syncUi();
			},
			onToggleShake: () => {
				this.persistSave({
					...this.saveState,
					settings: {
						...this.saveState.settings,
						shakeEnabled: !this.saveState.settings.shakeEnabled
					}
				});
				this.syncUi();
			},
			onResume: () => this.resume(),
			onRestart: () => this.startRun(this.sim.mode),
			onOpenTitle: () => this.openTitle(),
			onPause: () => {
				if (this.sim.phase === 'paused') this.resume();
				else this.pause();
			}
		});
		root.appendChild(this.ui.root);

		if (typeof MutationObserver !== 'undefined') {
			this.themeObserver = new MutationObserver(() => {
				this.scene?.setTheme(this.saveState.settings.paletteId, isNightThemeActive());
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
				this.sim.setPalette(synced.settings.paletteId);
				this.scene?.setTheme(synced.settings.paletteId, isNightThemeActive());
				this.syncUi();
			});
		}

		if (!this.listenersBound) {
			this.listenersBound = true;
			window.addEventListener('keydown', this.onKeyDown, { passive: false });
			window.addEventListener('blur', this.onBlur);
			document.addEventListener('visibilitychange', this.onVisibilityChange);
			stage.addEventListener('pointerdown', this.onPointerDown);
		}

		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () => this.sim.phase === 'playing' || this.sim.phase === 'paused',
				isPaused: () => this.sim.phase === 'paused',
				canRestart: () => true,
				isMuted: () => platformAudio.muted,
				handlesOwnShortcuts: { pause: true, restart: true },
				onPauseToggle: () => {
					if (this.sim.phase === 'paused') this.resume();
					else if (this.sim.phase === 'playing') this.pause();
				},
				onRestart: () => this.startRun(this.sim.mode),
				onMuteToggle: () => {
					platformAudio.toggleMute();
					ctx.notifyStateChange?.();
				}
			});
		}

		if (ctx.registerMetricsProvider) {
			ctx.registerMetricsProvider(() => this.scene?.getDrawCallMetrics() ?? null);
		}

		await Promise.resolve();
		onProgress?.(100);
	}

	public start(): void {
		if (this.destroyed) return;
		this.audio.playMenuBgm();
		this.syncUi();
		this.scheduleLoop();
	}

	public pause(): void {
		if (this.destroyed || this.sim.phase !== 'playing') return;
		this.sim.phase = 'paused';
		this.stopLoop();
		this.audio.setPaused(true);
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	public resume(): void {
		if (this.destroyed || this.sim.phase !== 'paused') return;
		this.sim.phase = 'playing';
		this.accumulator.reset();
		this.audio.setPaused(false);
		this.syncUi();
		this.scheduleLoop();
		this.ctx?.notifyStateChange?.();
	}

	public restart(): void {
		this.startRun(this.sim.mode);
	}

	public resize(width: number, height: number): void {
		if (!this.destroyed) this.scene?.resize(width, height);
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.stopLoop();
		if (this.listenersBound) {
			this.listenersBound = false;
			window.removeEventListener('keydown', this.onKeyDown);
			window.removeEventListener('blur', this.onBlur);
			document.removeEventListener('visibilitychange', this.onVisibilityChange);
			this.stageEl?.removeEventListener('pointerdown', this.onPointerDown);
		}
		this.themeObserver?.disconnect();
		this.themeObserver = null;
		this.unregisterBridge?.();
		this.unregisterBridge = null;
		this.audio.destroy();
		this.ui?.destroy();
		this.ui = null;
		this.scene?.dispose();
		this.scene = null;
		this.rootEl?.remove();
		this.rootEl = null;
		this.stageEl = null;
		this.accountSave = null;
		this.ctx = null;
	}
}

export function createStackTowerGame(): PlayableGame {
	return new StackTowerGame();
}
