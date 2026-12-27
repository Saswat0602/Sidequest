import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import {
	CRASH_FREEZE_SEC,
	PRACTICE_DEFAULT_FLAGS,
	RESUME_COUNTDOWN_SEC,
	VIEWPORT_HEIGHT_BLOCKS
} from '#lib/games/space-waves/game/constants.js';
import { WaveFixedAccumulator } from '#lib/games/space-waves/game/fixed-loop.js';
import {
	INPUT_KEY_SPACE,
	INPUT_KEY_UP,
	INPUT_KEY_W,
	INPUT_MOUSE,
	INPUT_TOUCH,
	InputQueue
} from '#lib/games/space-waves/game/input-queue.js';
import { RaceAiDirector } from '#lib/games/space-waves/game/race-ai.js';
import type {
	GameMode,
	HudSnapshot,
	LevelDef,
	RunState
} from '#lib/games/space-waves/game/types.js';
import { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import w101Raw from '#lib/games/space-waves/levels/world1/w1-01.json';
import { loadAllClassicLevels } from '#lib/games/space-waves/levels/level-loader.js';
import {
	claimDailyWheel,
	computeClassicRunReward,
	purchaseOrEquipCosmetic,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	unlockSpecialWorld
} from '#lib/games/space-waves/progression/economy.js';
import {
	createDefaultSpaceWavesSave,
	parseSpaceWavesSave,
	type SpaceWavesSaveData
} from '#lib/games/space-waves/progression/save.js';
import { SpaceWavesPixiScene } from '#lib/games/space-waves/renderer/pixi-scene.js';
import { SpaceWavesSoundEngine } from '#lib/games/space-waves/renderer/sound-engine.js';
import { SpaceWavesHud } from '#lib/games/space-waves/renderer/sw-hud.js';
import { SpaceWavesMenus, type SwMenuViewModel } from '#lib/games/space-waves/renderer/sw-menus.js';
import { SpaceWavesShop } from '#lib/games/space-waves/renderer/sw-shop.js';
import { injectSpaceWavesStyles } from '#lib/games/space-waves/renderer/sw-theme.js';
import { getWorldTheme } from '#lib/games/space-waves/renderer/theme-palettes.js';

const DEFAULT_LEVEL = w101Raw as LevelDef;
const SW_SAVE_STORAGE_KEY = 'sidequest:space-waves:save:v1';

function loadLocalSave(): SpaceWavesSaveData {
	try {
		const raw = localStorage.getItem(SW_SAVE_STORAGE_KEY);
		if (!raw) return createDefaultSpaceWavesSave();
		return parseSpaceWavesSave(JSON.parse(raw));
	} catch {
		return createDefaultSpaceWavesSave();
	}
}

function persistLocalSave(state: SpaceWavesSaveData): void {
	try {
		localStorage.setItem(SW_SAVE_STORAGE_KEY, JSON.stringify(state));
	} catch {
		// Ignore quota/storage errors in restricted/incognito browsers.
	}
}

export interface SpaceWavesControllerHooks {
	readonly onHudChange?: (snapshot: HudSnapshot) => void;
	readonly onFixedStep?: (sim: WaveSimulation, dt: number) => void;
}

/**
 * Imperative `PlayableGame` lifecycle controller for Space Waves.
 * Decouples the 240 Hz fixed-timestep simulation from the PixiJS v8 renderer and DOM chrome.
 */
export class SpaceWavesGameController implements PlayableGame {
	public readonly slug = 'space-waves';

	private readonly sim = new WaveSimulation();
	private readonly accumulator = new WaveFixedAccumulator();
	private readonly inputQueue = new InputQueue();
	private readonly sound = new SpaceWavesSoundEngine();
	private readonly raceAi = new RaceAiDirector();

	private scene: SpaceWavesPixiScene | null = null;
	private rootEl: HTMLDivElement | null = null;
	private hud: SpaceWavesHud | null = null;
	private menus: SpaceWavesMenus | null = null;
	private shop: SpaceWavesShop | null = null;
	private saveState: SpaceWavesSaveData = createDefaultSpaceWavesSave();
	private container: HTMLElement | null = null;
	private shellCtx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private hooks: SpaceWavesControllerHooks;
	private reducedFlash = false;
	private unlockedWorlds: string[] = ['world1', 'world2', 'world3'];
	private totalDiamonds = 0;
	private endlessBestMeters = 0;
	private classicBestPct: Record<string, number> = {};
	private classicCleanClear: Record<string, boolean> = {};
	private menuLevels: readonly LevelDef[] = [DEFAULT_LEVEL];

	private runState: RunState = 'READY';
	private mode: GameMode = 'classic';
	private currentLevel: LevelDef = DEFAULT_LEVEL;
	private attempt = 1;
	private practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
	private diamondsSession = 0;
	private crashPct = 0;
	private freezeTimer = 0;
	private countdownTimer = 0;
	private sparkCooldown = 0;
	private lastHudKey = '';
	private prevStateBeforePause: RunState = 'PLAYING';

	private rafId = 0;
	private lastFrameMs = 0;
	private listenersBound = false;
	private destroyed = false;

	constructor(hooks: SpaceWavesControllerHooks = {}) {
		this.hooks = hooks;
	}

	public setHooks(hooks: SpaceWavesControllerHooks): void {
		this.hooks = hooks;
		this.emitHud(true);
	}

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (this.destroyed) return;
		const code = e.code;
		if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
			e.preventDefault();
			if (e.repeat) return;
			this.sound.unlock();
			if (this.runState === 'READY') {
				this.beginRunFromReady();
			} else if (this.runState === 'RESULT_FAIL' || this.runState === 'RESULT_WIN') {
				if (code === 'Space') this.restartRun();
				return;
			}
			const bit =
				code === 'Space' ? INPUT_KEY_SPACE : code === 'ArrowUp' ? INPUT_KEY_UP : INPUT_KEY_W;
			this.inputQueue.setBit(bit, true, e.timeStamp / 1000);
			this.sound.playTap(true);
			return;
		}
		if (e.repeat) return;
		if (
			code === 'KeyR' &&
			(this.runState === 'PLAYING' ||
				this.runState === 'RESULT_FAIL' ||
				this.runState === 'RESULT_WIN')
		) {
			e.preventDefault();
			this.restartRun();
		} else if (code === 'KeyP' || code === 'Escape') {
			if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
				e.preventDefault();
				this.pause();
			} else if (this.runState === 'PAUSED') {
				e.preventDefault();
				this.resume();
			}
		} else if (code === 'KeyQ' && this.mode === 'practice' && this.runState === 'PLAYING') {
			this.placeCheckpoint();
		} else if (code === 'KeyE' && this.mode === 'practice' && this.runState === 'PLAYING') {
			this.removeCheckpoint();
		}
	};

	private readonly onKeyUp = (e: KeyboardEvent): void => {
		if (this.destroyed) return;
		const code = e.code;
		if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
			const bit =
				code === 'Space' ? INPUT_KEY_SPACE : code === 'ArrowUp' ? INPUT_KEY_UP : INPUT_KEY_W;
			this.inputQueue.setBit(bit, false, e.timeStamp / 1000);
			if (!this.inputQueue.isHoldingLive() && this.runState === 'PLAYING') {
				this.sound.playTap(false);
			}
		}
	};

	private readonly onPointerDown = (e: PointerEvent): void => {
		if (this.destroyed) return;
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		this.sound.unlock();
		if (this.runState === 'READY') {
			this.beginRunFromReady();
		} else if (this.runState === 'RESULT_FAIL' || this.runState === 'RESULT_WIN') {
			return;
		}
		const bit = e.pointerType === 'touch' ? INPUT_TOUCH : INPUT_MOUSE;
		this.inputQueue.setBit(bit, true, e.timeStamp / 1000);
		this.sound.playTap(true);
	};

	private readonly onPointerUp = (e: PointerEvent): void => {
		if (this.destroyed) return;
		const bit = e.pointerType === 'touch' ? INPUT_TOUCH : INPUT_MOUSE;
		this.inputQueue.setBit(bit, false, e.timeStamp / 1000);
	};

	private readonly onBlur = (): void => {
		if (this.destroyed) return;
		this.inputQueue.clearAll(performance.now() / 1000);
		if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
			this.pause();
		}
	};

	private readonly onVisibilityChange = (): void => {
		if (this.destroyed || !document.hidden) return;
		this.inputQueue.clearAll(performance.now() / 1000);
		if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
			this.pause();
		}
	};

	private readonly tick = (nowMs: number): void => {
		if (this.destroyed) return;
		this.rafId = 0;

		const rawDt = this.lastFrameMs > 0 ? (nowMs - this.lastFrameMs) / 1000 : 1 / 60;
		this.lastFrameMs = nowMs;

		try {
			this.stepFrame(rawDt);
		} catch (error: unknown) {
			this.stopLoop();
			this.shellCtx?.reportFailure?.(error);
			return;
		}

		if (this.needsAnimationLoop()) {
			this.scheduleLoop();
		}
	};

	private needsAnimationLoop(): boolean {
		return (
			!this.destroyed &&
			(this.runState === 'PLAYING' ||
				this.runState === 'CRASH_FREEZE' ||
				this.runState === 'RESUME_COUNTDOWN')
		);
	}

	private scheduleLoop(): void {
		if (this.rafId !== 0 || this.destroyed) return;
		this.lastFrameMs = performance.now();
		this.rafId = requestGameFrame(this.tick);
	}

	private stopLoop(): void {
		if (this.rafId === 0) return;
		const id = this.rafId;
		this.rafId = 0;
		cancelAnimationFrame(id);
		retireGameFrame(id);
	}

	private stepFrame(rawDt: number): void {
		const dt = Math.min(Math.max(rawDt, 0), 0.05);
		if (this.runState === 'CRASH_FREEZE') {
			this.freezeTimer -= dt;
			if (this.mode === 'race') {
				this.scene?.syncGhosts(this.raceAi.ghosts);
			}
			this.scene?.renderFrame(
				this.sim.currX,
				this.sim.currY,
				this.sim.targetAngleRad,
				this.sim.elapsedLevelTime,
				dt,
				false
			);
			if (this.freezeTimer <= 0) {
				this.runState = 'RESULT_FAIL';
				this.emitHud(true);
				this.menus?.showCrash(
					this.currentLevel.name,
					this.crashPct,
					this.sim.getMeters(),
					this.mode,
					this.diamondsSession,
					this.attempt
				);
			}
			return;
		}

		if (this.runState === 'RESUME_COUNTDOWN') {
			this.countdownTimer -= dt;
			if (this.mode === 'race') {
				this.scene?.syncGhosts(this.raceAi.ghosts);
			}
			this.scene?.renderFrame(
				this.sim.currX,
				this.sim.currY,
				this.sim.targetAngleRad,
				this.sim.elapsedLevelTime,
				dt,
				true
			);
			if (this.countdownTimer <= 0) {
				this.countdownTimer = 0;
				this.runState = 'PLAYING';
				this.accumulator.reset(performance.now() / 1000);
				this.emitHud(true);
			} else {
				this.emitHud(false);
			}
			return;
		}

		if (this.runState !== 'PLAYING') {
			if (this.mode === 'race') {
				this.scene?.syncGhosts(this.raceAi.ghosts);
			}
			this.scene?.renderFrame(
				this.sim.currX,
				this.sim.currY,
				this.sim.targetAngleRad,
				this.sim.elapsedLevelTime,
				dt,
				true
			);
			return;
		}

		const alpha = this.accumulator.advance(dt, (simTimeSec, fixedDt) => {
			if (this.runState !== 'PLAYING') return;
			const holding = this.inputQueue.consumeUpTo(simTimeSec);
			const ev = this.sim.step(holding, fixedDt);
			if (this.mode === 'race') {
				this.raceAi.step(fixedDt, this.sim.currX);
			}
			this.hooks.onFixedStep?.(this.sim, fixedDt);

			if (ev.directionChanged || ev.slideChanged) {
				this.scene?.pushTrailCorner(this.sim.currX, this.sim.currY);
			}
			if (ev.diamondsPicked > 0) {
				this.diamondsSession += ev.diamondsPicked * 10;
				this.scene?.emitDiamond(this.sim.currX, this.sim.currY);
				this.sound.playDiamond();
			}
			if (ev.crashed) {
				this.handleCrash();
				return;
			}
			if (ev.finished) {
				this.handleWin();
				return;
			}
		});

		if (this.sim.isSliding && this.runState === 'PLAYING') {
			this.sparkCooldown -= dt;
			if (this.sparkCooldown <= 0) {
				this.sparkCooldown = 0.04;
				const dirY = this.sim.currY > VIEWPORT_HEIGHT_BLOCKS * 0.5 ? 1 : -1;
				this.scene?.emitSlideSpark(this.sim.currX, this.sim.currY, dirY);
				this.sound.playSlideTick();
			}
		} else {
			this.sparkCooldown = 0;
		}

		const drawX = this.sim.prevX + (this.sim.currX - this.sim.prevX) * alpha;
		const drawY = this.sim.prevY + (this.sim.currY - this.sim.prevY) * alpha;
		if (this.mode === 'race') {
			this.scene?.syncGhosts(this.raceAi.ghosts);
		}
		this.scene?.renderFrame(
			drawX,
			drawY,
			this.sim.targetAngleRad,
			this.sim.elapsedLevelTime,
			dt,
			this.runState === 'PLAYING'
		);
		this.emitHud(false);
	}

	private handleCrash(): void {
		this.crashPct = this.sim.getProgressPct();
		this.sound.playCrash();
		this.scene?.emitCrash(this.sim.currX, this.sim.currY);
		this.inputQueue.clearAll(performance.now() / 1000);

		const cps = this.sim.getCheckpoints();
		if (this.mode === 'practice' && cps.length > 0 && this.practiceFlagsLeft > 0) {
			this.practiceFlagsLeft -= 1;
			const top = cps[cps.length - 1];
			this.sim.resetTo(top.x, top.y, top.elapsedLevelTime, false);
			this.scene?.resetTrail(top.x, top.y);
			this.countdownTimer = RESUME_COUNTDOWN_SEC;
			this.runState = 'RESUME_COUNTDOWN';
			this.emitHud(true);
			return;
		}

		this.freezeTimer = CRASH_FREEZE_SEC;
		this.runState = 'CRASH_FREEZE';
		if (!this.reducedFlash) {
			this.scene?.triggerShake(4.5, CRASH_FREEZE_SEC);
		}
		this.emitHud(true);
	}

	private applySaveToRuntime(state: SpaceWavesSaveData): void {
		this.saveState = state;
		this.totalDiamonds = state.diamonds;
		this.endlessBestMeters = state.endlessBestMeters;
		this.unlockedWorlds = [...state.unlockedWorlds];
		this.classicBestPct = { ...state.classicBestPct };
		this.classicCleanClear = { ...state.classicCleanClear };
		this.reducedFlash = state.settings.reducedFlash;
		const arrow =
			SW_ARROW_CATALOG.find((a) => a.id === state.equipped.arrow) ?? SW_ARROW_CATALOG[0];
		const color =
			SW_COLOR_CATALOG.find((c) => c.id === state.equipped.color) ?? SW_COLOR_CATALOG[0];
		this.scene?.setCosmetics(arrow.spriteKey, 0xffffff, color.hex);
	}

	private recordClassicProgress(runPct: number, isCleanWin: boolean): number {
		if (this.mode !== 'classic') return 0;
		const prev = this.saveState.classicBestPct[this.currentLevel.id] ?? 0;
		const pbReward = computeClassicRunReward(prev, runPct, this.currentLevel.difficulty);
		const earned = pbReward + this.diamondsSession;
		const nextPct = Math.max(prev, runPct);
		const nextState: SpaceWavesSaveData = {
			...this.saveState,
			diamonds: this.saveState.diamonds + earned,
			classicBestPct: { ...this.saveState.classicBestPct, [this.currentLevel.id]: nextPct },
			classicCleanClear: isCleanWin
				? { ...this.saveState.classicCleanClear, [this.currentLevel.id]: true }
				: this.saveState.classicCleanClear
		};
		this.applySaveToRuntime(nextState);
		persistLocalSave(nextState);
		return earned;
	}

	private handleWin(): void {
		this.sound.playWin();
		this.inputQueue.clearAll(performance.now() / 1000);
		const isClean = this.mode === 'classic';
		const earned = isClean ? this.recordClassicProgress(100, true) : this.diamondsSession;
		this.diamondsSession = 0;
		this.runState = 'RESULT_WIN';
		this.stopLoop();
		this.emitHud(true);
		this.menus?.showWin(this.currentLevel.name, this.mode, earned, this.attempt, isClean);
	}

	private beginRunFromReady(): void {
		this.runState = 'PLAYING';
		this.accumulator.reset(performance.now() / 1000);
		this.scene?.resetTrail(this.sim.currX, this.sim.currY);
		this.emitHud(true);
		this.scheduleLoop();
	}

	private getMenuViewModel(): SwMenuViewModel {
		return {
			diamonds: this.totalDiamonds + this.diamondsSession,
			unlockedWorlds: this.unlockedWorlds,
			classicBestPct: this.classicBestPct,
			classicCleanClear: this.classicCleanClear,
			levels: this.menuLevels,
			activeMode: this.mode,
			activeLevel: this.currentLevel,
			reducedFlash: this.reducedFlash,
			endlessBestMeters: this.endlessBestMeters
		};
	}

	public openMenu(): void {
		if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
			this.pause();
		}
		this.runState = 'MENU';
		this.stopLoop();
		this.menus?.showStages(this.getMenuViewModel());
		this.emitHud(true);
	}

	public loadLevel(level: LevelDef, mode: GameMode = 'classic'): void {
		this.currentLevel = level;
		this.mode = mode;
		this.attempt = 1;
		this.practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
		this.diamondsSession = 0;
		this.crashPct = 0;
		this.sim.loadLevel(level);
		this.inputQueue.clearAll(performance.now() / 1000);
		this.accumulator.reset(performance.now() / 1000);
		this.scene?.setLevel(level, getWorldTheme(level.worldId));
		if (mode === 'race') {
			this.raceAi.reset(level, Date.now() & 0xfffffff);
			this.scene?.syncGhosts(this.raceAi.ghosts);
		} else {
			this.raceAi.stop();
			this.scene?.syncGhosts([]);
		}
		this.menus?.hide();
		this.shop?.hide();
		this.runState = 'READY';
		this.stopLoop();
		this.renderStatic();
		this.emitHud(true);
	}

	public restartRun(): void {
		this.attempt += 1;
		this.crashPct = 0;
		this.practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
		this.sim.loadLevel(this.currentLevel);
		this.inputQueue.clearAll(performance.now() / 1000);
		this.accumulator.reset(performance.now() / 1000);
		this.scene?.resetDiamonds();
		this.scene?.resetTrail(0, this.currentLevel.spawnY);
		this.scene?.setCheckpoints([]);
		if (this.mode === 'race') {
			this.raceAi.reset(this.currentLevel, (Date.now() + this.attempt * 31) & 0xfffffff);
			this.scene?.syncGhosts(this.raceAi.ghosts);
		} else {
			this.raceAi.stop();
			this.scene?.syncGhosts([]);
		}
		this.menus?.hide();
		this.shop?.hide();
		this.runState = 'READY';
		this.stopLoop();
		this.renderStatic();
		this.emitHud(true);
	}

	public placeCheckpoint(): void {
		if (this.mode !== 'practice') return;
		this.sim.pushCheckpoint();
		this.scene?.setCheckpoints(this.sim.getCheckpoints());
		this.sound.playCheckpoint();
		this.emitHud(true);
	}

	public removeCheckpoint(): void {
		if (this.mode !== 'practice') return;
		this.sim.popCheckpoint();
		this.scene?.setCheckpoints(this.sim.getCheckpoints());
		this.emitHud(true);
	}

	public setMode(mode: GameMode): void {
		if (this.mode === mode) return;
		this.mode = mode;
		this.practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
		this.sim.clearCheckpoints();
		this.scene?.setCheckpoints([]);
		this.emitHud(true);
	}

	private renderStatic(): void {
		if (this.mode === 'race') {
			this.scene?.syncGhosts(this.raceAi.ghosts);
		}
		this.scene?.renderFrame(
			this.sim.currX,
			this.sim.currY,
			this.sim.targetAngleRad,
			this.sim.elapsedLevelTime,
			0,
			true
		);
	}

	private emitHud(force: boolean): void {
		const snap: HudSnapshot = {
			runState: this.runState,
			mode: this.mode,
			levelId: this.currentLevel.id,
			levelName: this.currentLevel.name,
			progressPct: this.sim.getProgressPct(),
			meters: this.sim.getMeters(),
			attempt: this.attempt,
			practiceFlagsLeft: this.practiceFlagsLeft,
			practiceCheckpoints: this.sim.getCheckpoints().length,
			diamondsSession: this.diamondsSession,
			crashPct: this.crashPct,
			countdownSec: Math.max(0, Number(this.countdownTimer.toFixed(1))),
			racePositions: this.mode === 'race' ? [...this.raceAi.progressOut] : undefined
		};
		const key = `${snap.runState}|${snap.mode}|${snap.levelId}|${snap.progressPct}|${snap.meters}|${snap.attempt}|${snap.practiceFlagsLeft}|${snap.practiceCheckpoints}|${snap.diamondsSession}|${snap.countdownSec}`;
		if (!force && key === this.lastHudKey) return;
		this.lastHudKey = key;
		this.hud?.update(snap, this.totalDiamonds);
		this.hooks.onHudChange?.(snap);
		this.shellCtx?.notifyStateChange?.();
	}

	private bindListeners(): void {
		if (this.listenersBound || !this.scene) return;
		this.listenersBound = true;
		window.addEventListener('keydown', this.onKeyDown, { passive: false });
		window.addEventListener('keyup', this.onKeyUp);
		window.addEventListener('blur', this.onBlur);
		document.addEventListener('visibilitychange', this.onVisibilityChange);
		this.scene.canvas.addEventListener('pointerdown', this.onPointerDown);
		window.addEventListener('pointerup', this.onPointerUp);
		window.addEventListener('pointercancel', this.onPointerUp);
	}

	private unbindListeners(): void {
		if (!this.listenersBound) return;
		this.listenersBound = false;
		window.removeEventListener('keydown', this.onKeyDown);
		window.removeEventListener('keyup', this.onKeyUp);
		window.removeEventListener('blur', this.onBlur);
		document.removeEventListener('visibilitychange', this.onVisibilityChange);
		this.scene?.canvas.removeEventListener('pointerdown', this.onPointerDown);
		window.removeEventListener('pointerup', this.onPointerUp);
		window.removeEventListener('pointercancel', this.onPointerUp);
	}

	public async init(
		container: HTMLElement,
		ctx: GameShellContext,
		onProgress?: (pct: number) => void
	): Promise<void> {
		this.container = container;
		this.shellCtx = ctx;
		onProgress?.(15);
		injectSpaceWavesStyles();

		const rootEl = document.createElement('div');
		rootEl.className = 'sw-root';
		container.appendChild(rootEl);
		this.rootEl = rootEl;

		const canvasWrap = document.createElement('div');
		canvasWrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
		rootEl.appendChild(canvasWrap);

		const scene = new SpaceWavesPixiScene(canvasWrap, {
			onContextLost: () => {
				if (this.runState === 'PLAYING') this.pause();
			}
		});
		this.scene = scene;

		const ok = await scene.init();
		if (!ok || this.destroyed || ctx.signal?.aborted) {
			scene.destroy();
			if (this.scene === scene) this.scene = null;
			rootEl.remove();
			if (this.rootEl === rootEl) this.rootEl = null;
			return;
		}

		this.hud = new SpaceWavesHud({
			onPause: () => {
				if (this.runState === 'PAUSED') this.resume();
				else this.pause();
			},
			onRestart: () => this.restartRun(),
			onOpenMenu: () => this.openMenu(),
			onPlaceFlag: () => this.placeCheckpoint(),
			onRemoveFlag: () => this.removeCheckpoint()
		});
		this.menus = new SpaceWavesMenus({
			onSelectLevel: (level, mode) => this.loadLevel(level, mode),
			onStartEndless: () => this.loadLevel(this.currentLevel, 'endless'),
			onStartRace: (level) => this.loadLevel(level, 'race'),
			onUnlockWorld: (worldId) => {
				const next = unlockSpecialWorld(this.saveState, worldId);
				if (next) {
					this.applySaveToRuntime(next);
					persistLocalSave(next);
					this.menus?.showStages(this.getMenuViewModel());
				}
			},
			onTogglePractice: () => {
				this.setMode(this.mode === 'practice' ? 'classic' : 'practice');
				if (this.runState === 'PAUSED') this.menus?.showPause(this.getMenuViewModel());
			},
			onToggleReducedFlash: () => {
				const next: SpaceWavesSaveData = {
					...this.saveState,
					settings: {
						...this.saveState.settings,
						reducedFlash: !this.saveState.settings.reducedFlash
					}
				};
				this.applySaveToRuntime(next);
				persistLocalSave(next);
				if (this.runState === 'PAUSED') this.menus?.showPause(this.getMenuViewModel());
			},
			onResume: () => this.resume(),
			onRetry: () => this.restartRun(),
			onOpenStages: () => this.openMenu(),
			onOpenShop: () => {
				this.menus?.hide();
				this.shop?.show(this.saveState);
			}
		});
		this.shop = new SpaceWavesShop({
			onPurchaseOrEquip: (category, itemId) => {
				const next = purchaseOrEquipCosmetic(this.saveState, category, itemId);
				if (next) {
					this.applySaveToRuntime(next);
					persistLocalSave(next);
					this.shop?.show(this.saveState);
					this.emitHud(true);
				}
			},
			onSpinDailyWheel: () => {
				const res = claimDailyWheel(this.saveState, Math.random());
				if (res) {
					this.applySaveToRuntime(res.state);
					persistLocalSave(res.state);
					this.shop?.show(this.saveState, `Daily Wheel: +${res.awarded} ◆!`);
					this.emitHud(true);
				}
			},
			onClose: () => {
				this.shop?.hide();
				this.menus?.showStages(this.getMenuViewModel());
			}
		});
		rootEl.append(this.hud.root, this.menus.root, this.shop.root);

		onProgress?.(75);
		this.sound.attach();
		this.applySaveToRuntime(loadLocalSave());
		this.loadLevel(DEFAULT_LEVEL, 'classic');
		this.bindListeners();

		void loadAllClassicLevels().then((levels) => {
			if (this.destroyed || levels.length === 0) return;
			this.menuLevels = levels;
			if (this.runState === 'MENU') this.menus?.showStages(this.getMenuViewModel());
		});

		if (ctx.registerShellBridge) {
			this.unregisterBridge = ctx.registerShellBridge({
				canPause: () =>
					this.runState === 'PLAYING' ||
					this.runState === 'PAUSED' ||
					this.runState === 'RESUME_COUNTDOWN',
				isPaused: () => this.runState === 'PAUSED',
				canRestart: () => true,
				isMuted: () => platformAudio.muted,
				handlesOwnShortcuts: { pause: true, restart: true },
				onPauseToggle: () => {
					if (this.runState === 'PAUSED') this.resume();
					else if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
						this.pause();
					}
				},
				onRestart: () => this.restartRun(),
				onMuteToggle: () => {
					platformAudio.toggleMute();
					this.shellCtx?.notifyStateChange?.();
				}
			});
		}

		if (ctx.registerMetricsProvider) {
			ctx.registerMetricsProvider(() => ({
				drawCalls: 4,
				geometries: 1,
				textures: 2
			}));
		}

		onProgress?.(100);
	}

	public start(): void {
		if (this.destroyed) return;
		this.renderStatic();
		this.emitHud(true);
	}

	public pause(): void {
		if (this.runState === 'PAUSED' || this.destroyed) return;
		if (this.runState !== 'PLAYING' && this.runState !== 'RESUME_COUNTDOWN') return;
		this.prevStateBeforePause = this.runState;
		this.runState = 'PAUSED';
		this.inputQueue.clearAll(performance.now() / 1000);
		this.stopLoop();
		this.menus?.showPause(this.getMenuViewModel());
		this.emitHud(true);
	}

	public resume(): void {
		if (this.runState !== 'PAUSED' || this.destroyed) return;
		this.menus?.hide();
		this.runState = this.prevStateBeforePause;
		this.accumulator.reset(performance.now() / 1000);
		this.emitHud(true);
		this.scheduleLoop();
	}

	public restart(): void {
		this.restartRun();
	}

	public resize(): void {
		if (!this.destroyed) this.renderStatic();
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.stopLoop();
		this.unbindListeners();
		this.unregisterBridge?.();
		this.unregisterBridge = null;
		this.sound.destroy();
		this.hud?.destroy();
		this.hud = null;
		this.menus?.destroy();
		this.menus = null;
		this.shop?.destroy();
		this.shop = null;
		this.scene?.destroy();
		this.scene = null;
		this.rootEl?.remove();
		this.rootEl = null;
		this.container = null;
		this.shellCtx = null;
	}
}

export function createSpaceWavesGame(): PlayableGame {
	return new SpaceWavesGameController();
}
