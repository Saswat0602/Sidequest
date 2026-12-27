import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
import { RicochetAudio } from '#lib/games/ricochet-breaker/audio/ricochet-audio.js';
import { RicochetSimulation } from '#lib/games/ricochet-breaker/game/simulation.js';
import type { RicochetPhase } from '#lib/games/ricochet-breaker/game/types.js';
import {
	createDefaultRicochetSave,
	ricochetBreakerSaveDescriptor,
	type RicochetSaveData
} from '#lib/games/ricochet-breaker/progression/save.js';
import { RicochetCanvasRenderer } from '#lib/games/ricochet-breaker/renderer/ricochet-canvas.js';
import { RicochetUi } from '#lib/games/ricochet-breaker/renderer/ricochet-ui.js';

function isNightActive(): boolean {
	if (typeof document === 'undefined') return true;
	return document.documentElement.dataset.theme !== 'day';
}

export class RicochetBreakerGame implements PlayableGame {
	public readonly slug = 'ricochet-breaker';

	private readonly sim = new RicochetSimulation();
	private readonly accumulator = new FixedStepAccumulator();
	private readonly audio = new RicochetAudio();

	private rootEl: HTMLDivElement | null = null;
	private stageEl: HTMLDivElement | null = null;
	private renderer: RicochetCanvasRenderer | null = null;
	private ui: RicochetUi | null = null;
	private accountSave: AccountStateController<RicochetSaveData> | null = null;
	private saveState: RicochetSaveData = createDefaultRicochetSave();
	private ctx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private themeObserver: MutationObserver | null = null;

	private rafId: number | null = null;
	private lastFrameMs = 0;
	private aiming = false;
	private activePointerId: number | null = null;
	private phaseBeforePause: RicochetPhase = 'aiming';
	private isNewBest = false;
	private listenersBound = false;
	private destroyed = false;

	private persistSave(next: RicochetSaveData): void {
		this.saveState = next;
		this.accountSave?.save(next);
	}

	private handleGameOver(): void {
		const snap = this.sim.getSnapshot();
		this.isNewBest = snap.turn > this.saveState.bestTurn;
		this.persistSave({
			...this.saveState,
			bestTurn: Math.max(this.saveState.bestTurn, snap.turn),
			bestScore: Math.max(this.saveState.bestScore, snap.score),
			bestMaxBalls: Math.max(this.saveState.bestMaxBalls, snap.maxBalls),
			totalBricksBroken: this.saveState.totalBricksBroken + snap.bricksBroken,
			totalGames: this.saveState.totalGames + 1
		});
		this.audio.playGameOver();
		this.renderer?.triggerShake(6, 0.25);
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	private startRun(): void {
		this.audio.unlock();
		this.aiming = false;
		this.activePointerId = null;
		this.isNewBest = false;
		this.accumulator.reset();
		this.sim.reset('aiming');
		this.audio.setPaused(false);
		this.audio.syncGameplayBgm(false);
		this.syncUi();
		this.scheduleLoop();
		this.ctx?.notifyStateChange?.();
	}

	private syncUi(): void {
		this.ui?.update(
			this.sim.getSnapshot(),
			this.saveState.bestTurn,
			this.saveState.settings.shakeEnabled,
			this.isNewBest
		);
	}

	private readonly onPointerDown = (e: PointerEvent): void => {
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		this.audio.unlock();
		if (this.sim.phase !== 'aiming') return;
		this.aiming = true;
		this.activePointerId = e.pointerId;
		const pt = this.renderer?.clientToLogical(e.clientX, e.clientY);
		if (pt) this.sim.updateAim(pt.x, pt.y);
	};

	private readonly onPointerMove = (e: PointerEvent): void => {
		if (!this.aiming || e.pointerId !== this.activePointerId || this.sim.phase !== 'aiming') return;
		const pt = this.renderer?.clientToLogical(e.clientX, e.clientY);
		if (!pt) return;
		const ray = this.sim.updateAim(pt.x, pt.y);
		if (ray.valid) this.audio.playAimTick();
	};

	private readonly onPointerUp = (e: PointerEvent): void => {
		if (!this.aiming || e.pointerId !== this.activePointerId) return;
		this.aiming = false;
		this.activePointerId = null;
		if (this.sim.phase !== 'aiming') {
			this.sim.clearAim();
			return;
		}
		const pt = this.renderer?.clientToLogical(e.clientX, e.clientY);
		if (pt && this.sim.launchVolley(pt.x, pt.y)) {
			this.audio.playLaunchVolley();
			this.syncUi();
		}
	};

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (e.repeat) return;
		if (e.code === 'KeyP' || e.code === 'Escape') {
			if (
				this.sim.phase === 'aiming' ||
				this.sim.phase === 'firing' ||
				this.sim.phase === 'recalling'
			) {
				e.preventDefault();
				this.pause();
			} else if (this.sim.phase === 'paused') {
				e.preventDefault();
				this.resume();
			}
			return;
		}
		if (e.code === 'Space' && this.sim.phase === 'firing') {
			e.preventDefault();
			this.sim.toggleFastForward();
			this.audio.playFastForward();
			this.syncUi();
			return;
		}
		if (e.code === 'ArrowDown' && this.sim.phase === 'firing') {
			e.preventDefault();
			this.sim.recallBalls();
			this.audio.playRecall();
			this.syncUi();
			return;
		}
		if (e.code === 'KeyR' && (this.sim.phase === 'game_over' || this.sim.phase === 'paused')) {
			e.preventDefault();
			this.startRun();
		}
	};

	private readonly onBlur = (): void => {
		this.aiming = false;
		this.activePointerId = null;
		this.sim.clearAim();
		if (this.sim.phase === 'firing') this.pause();
	};

	private readonly onVisibilityChange = (): void => {
		if (document.hidden && (this.sim.phase === 'aiming' || this.sim.phase === 'firing')) {
			this.pause();
		}
	};

	private readonly tick = (nowMs: number): void => {
		this.rafId = null;
		if (this.destroyed) return;
		const dt =
			this.lastFrameMs > 0
				? Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000))
				: 1 / 60;
		this.lastFrameMs = nowMs;

		try {
			if (this.sim.phase !== 'paused') {
				this.accumulator.advance(dt, (fixedDt) => {
					const ev = this.sim.step(fixedDt);
					if (ev.ballEmitted) this.audio.playBallEmit(nowMs);
					if (ev.wallBounce) this.audio.playWallBounce(nowMs);
					if (ev.armorHit) this.audio.playArmorHit(nowMs);
					else if (ev.brickHit) this.audio.playBrickHit(this.sim.turnCombo, nowMs);
					if (ev.brickBreak) this.audio.playBrickBreak();
					if (ev.plusBallPicked) this.audio.playPlusBall();
					if (ev.laserTriggered) {
						this.audio.playLaser();
						this.renderer?.triggerShake(2.2, 0.12);
					}
					if (ev.bombTriggered) {
						this.audio.playBomb();
						this.renderer?.triggerShake(4.2, 0.18);
					}
					if (ev.scatterTriggered) this.audio.playScatter();
					if (ev.comboSurge) this.audio.playComboSurge();
					if (ev.allClear) this.audio.playAllClear();
					if (ev.rowDescended) {
						this.audio.playRowDescend();
						this.audio.syncGameplayBgm(this.sim.dangerActive);
						this.syncUi();
					}
					if (ev.dangerEntered) this.audio.playDangerAlert();
					if (ev.gameOver) this.handleGameOver();
				});
			}
			this.renderer?.render(this.sim, dt, this.saveState.settings.shakeEnabled);
		} catch (err) {
			this.ctx?.reportFailure?.(err);
			return;
		}

		if (this.sim.phase !== 'paused') this.scheduleLoop();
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
		onProgress?.(25);

		const root = document.createElement('div');
		root.className = 'rb-root';
		const stage = document.createElement('div');
		stage.className = 'rb-stage';
		root.appendChild(stage);
		container.appendChild(root);
		this.rootEl = root;
		this.stageEl = stage;

		this.renderer = new RicochetCanvasRenderer(stage, (err) => ctx.reportFailure?.(err));
		this.renderer.setNight(isNightActive());

		this.accountSave = createAccountStateController<RicochetSaveData>(
			ricochetBreakerSaveDescriptor,
			ctx.owner,
			() => !this.destroyed
		);
		this.saveState = this.accountSave.load();
		this.sim.reset('title');

		this.ui = new RicochetUi({
			onStart: () => this.startRun(),
			onToggleSpeed: () => {
				this.sim.toggleFastForward();
				this.audio.playFastForward();
				this.syncUi();
			},
			onRecall: () => {
				this.sim.recallBalls();
				this.audio.playRecall();
				this.syncUi();
			},
			onToggleShake: () => {
				this.persistSave({
					...this.saveState,
					settings: { shakeEnabled: !this.saveState.settings.shakeEnabled }
				});
				this.syncUi();
			},
			onPause: () => {
				if (this.sim.phase === 'paused') this.resume();
				else this.pause();
			},
			onResume: () => this.resume(),
			onRestart: () => this.startRun()
		});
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
			window.addEventListener('pointermove', this.onPointerMove);
			window.addEventListener('pointerup', this.onPointerUp);
			window.addEventListener('pointercancel', this.onPointerUp);
			window.addEventListener('keydown', this.onKeyDown, { passive: false });
			window.addEventListener('blur', this.onBlur);
			document.addEventListener('visibilitychange', this.onVisibilityChange);
		}

		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () =>
					this.sim.phase === 'aiming' ||
					this.sim.phase === 'firing' ||
					this.sim.phase === 'recalling' ||
					this.sim.phase === 'paused',
				isPaused: () => this.sim.phase === 'paused',
				canRestart: () => true,
				isMuted: () => platformAudio.muted,
				handlesOwnShortcuts: { pause: true, restart: true },
				onPauseToggle: () => {
					if (this.sim.phase === 'paused') this.resume();
					else if (this.sim.phase !== 'title' && this.sim.phase !== 'game_over') this.pause();
				},
				onRestart: () => this.startRun(),
				onMuteToggle: () => {
					platformAudio.toggleMute();
					ctx.notifyStateChange?.();
				}
			});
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
		if (
			this.destroyed ||
			this.sim.phase === 'paused' ||
			this.sim.phase === 'title' ||
			this.sim.phase === 'game_over'
		)
			return;
		this.phaseBeforePause = this.sim.phase;
		this.sim.phase = 'paused';
		this.aiming = false;
		this.sim.clearAim();
		this.stopLoop();
		this.audio.setPaused(true);
		this.syncUi();
		this.ctx?.notifyStateChange?.();
	}

	public resume(): void {
		if (this.destroyed || this.sim.phase !== 'paused') return;
		this.sim.phase = this.phaseBeforePause;
		this.accumulator.reset();
		this.audio.setPaused(false);
		this.syncUi();
		this.scheduleLoop();
		this.ctx?.notifyStateChange?.();
	}

	public restart(): void {
		this.startRun();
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
			window.removeEventListener('pointermove', this.onPointerMove);
			window.removeEventListener('pointerup', this.onPointerUp);
			window.removeEventListener('pointercancel', this.onPointerUp);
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
		this.rootEl?.remove();
		this.rootEl = null;
		this.stageEl = null;
		this.accountSave = null;
		this.ctx = null;
	}
}

export function createRicochetBreakerGame(): PlayableGame {
	return new RicochetBreakerGame();
}
