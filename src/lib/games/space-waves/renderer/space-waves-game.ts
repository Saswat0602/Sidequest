import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import { authState } from '#lib/platform/auth/client-auth.svelte.js';
import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import {
	createAccountStateController,
	type AccountStateController
} from '#lib/platform/progression/game-storage.js';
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
import {
	SW_BOARD_CLASSIC,
	SW_BOARD_ENDLESS,
	SW_BOARD_RACE
} from '#lib/games/space-waves/game/rules.js';
import type {
	EndlessChunkDef,
	GameMode,
	HudSnapshot,
	LevelDef,
	RunState
} from '#lib/games/space-waves/game/types.js';
import { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import endlessChunksRaw from '#lib/games/space-waves/levels/endless-chunks.json';
import { loadAllClassicLevels } from '#lib/games/space-waves/levels/level-loader.js';
import w101Raw from '#lib/games/space-waves/levels/world1/w1-01.json';
import {
	applyRunXpAndUnlocks,
	claimDailyWheel,
	computeClassicRunReward,
	equipOwnedCosmetic,
	purchaseOrEquipCosmetic,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG,
	unlockSpecialWorld
} from '#lib/games/space-waves/progression/economy.js';
import {
	computeXpForRun,
	levelFromXp,
	type RaceDifficulty
} from '#lib/games/space-waves/progression/leveling.js';
import {
	createDefaultSpaceWavesSave,
	spaceWavesSaveDescriptor,
	type SpaceWavesSaveData
} from '#lib/games/space-waves/progression/save.js';
import { EndlessStreamController } from '#lib/games/space-waves/renderer/endless-stream.js';
import { SpaceWavesPixiScene } from '#lib/games/space-waves/renderer/pixi-scene.js';
import { SpaceWavesSoundEngine } from '#lib/games/space-waves/renderer/sound-engine.js';
import { SpaceWavesDashboard } from '#lib/games/space-waves/renderer/sw-dashboard.js';
import { SpaceWavesGiftOverlay } from '#lib/games/space-waves/renderer/sw-gift.js';
import { SpaceWavesHud } from '#lib/games/space-waves/renderer/sw-hud.js';
import { SpaceWavesMenus, type SwMenuViewModel } from '#lib/games/space-waves/renderer/sw-menus.js';
import { SpaceWavesSettingsOverlay } from '#lib/games/space-waves/renderer/sw-settings.js';
import { SpaceWavesShop } from '#lib/games/space-waves/renderer/sw-shop.js';
import { SpaceWavesSkinWardrobe } from '#lib/games/space-waves/renderer/sw-skin-wardrobe.js';
import { injectSpaceWavesStyles } from '#lib/games/space-waves/renderer/sw-theme.js';
import {
	getDashboardPalette,
	getWorldTheme
} from '#lib/games/space-waves/renderer/theme-palettes.js';

const DEFAULT_LEVEL = w101Raw as LevelDef;
const ENDLESS_CHUNKS = endlessChunksRaw as readonly EndlessChunkDef[];
const ENDLESS_BASE_LEVEL: LevelDef = {
	id: 'endless',
	worldId: 'world1',
	index: 0,
	name: 'Endless',
	difficulty: 'green',
	speedTier: 1.0,
	waveMode: 'normal',
	allowSafeSlide: true,
	bpm: 128,
	musicTrackId: 'bgm_deep_space',
	lengthBlocks: 999_999,
	spawnY: 6.0,
	obstacles: []
};

function normalizeEventTimeSec(timeStampMs: number): number {
	const nowSec = performance.now() / 1000;
	const evSec = timeStampMs / 1000;
	if (!Number.isFinite(evSec) || Math.abs(evSec - nowSec) > 1.0) return nowSec;
	return evSec;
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
	private readonly endlessStream = new EndlessStreamController(ENDLESS_CHUNKS, 0x2468ace1);
	private readonly collectedDiamondIds = new Set<string>();

	private accountSave: AccountStateController<SpaceWavesSaveData> | null = null;
	private activeRunToken: string | null = null;
	private runStartMs = 0;

	private scene: SpaceWavesPixiScene | null = null;
	private rootEl: HTMLDivElement | null = null;
	private hud: SpaceWavesHud | null = null;
	private dashboard: SpaceWavesDashboard | null = null;
	private menus: SpaceWavesMenus | null = null;
	private shop: SpaceWavesShop | null = null;
	private skinWardrobe: SpaceWavesSkinWardrobe | null = null;
	private giftOverlay: SpaceWavesGiftOverlay | null = null;
	private settingsOverlay: SpaceWavesSettingsOverlay | null = null;
	private toastEl: HTMLDivElement | null = null;
	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	private dashboardVisible = false;
	private runDiamondsPicked = 0;
	private runStarCoinsPicked = 0;
	private lastAliveGhosts = 0;
	private saveState: SpaceWavesSaveData = createDefaultSpaceWavesSave();
	private container: HTMLElement | null = null;
	private shellCtx: GameShellContext | null = null;
	private unregisterBridge: (() => void) | null = null;
	private hooks: SpaceWavesControllerHooks;
	private reducedFlash = false;
	private screenShake = true;
	private resultShownAtMs = 0;
	private unlockedWorlds: string[] = ['world1', 'world2', 'world3'];
	private totalDiamonds = 0;
	private endlessBestMeters = 0;
	private classicBestPct: Record<string, number> = {};
	private classicCleanClear: Record<string, boolean> = {};
	private menuLevels: readonly LevelDef[] = [DEFAULT_LEVEL];

	private runState: RunState = 'READY';
	private mode: GameMode = 'classic';
	private currentLevel: LevelDef = DEFAULT_LEVEL;
	private lastClassicLevel: LevelDef = DEFAULT_LEVEL;
	private attempt = 1;
	private practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
	private diamondsSession = 0;
	private lastRunEarned = 0;
	private crashPct = 0;
	private freezeTimer = 0;
	private countdownTimer = 0;
	private sparkCooldown = 0;
	private lastHudKey = '';
	private prevStateBeforePause: RunState = 'PLAYING';

	private rafId = 0;
	private lastFrameMs = 0;
	private lastFrameWallSec = 0;
	private lastFrameDtSec = 1 / 60;
	private listenersBound = false;
	private destroyed = false;

	constructor(hooks: SpaceWavesControllerHooks = {}) {
		this.hooks = hooks;
	}

	public setHooks(hooks: SpaceWavesControllerHooks): void {
		this.hooks = hooks;
		this.emitHud(true);
	}

	/**
	 * Maps an event wall-clock timestamp into the accumulator's simulation clock domain
	 * so inputs stay sub-tick accurate WITHOUT ever drifting behind wall clock after stalls.
	 */
	private mapEventToSimTime(timeStampMs: number, immediateIfStarting: boolean): number {
		const simNow = this.accumulator.getSimTimeSec();
		if (immediateIfStarting) return simNow;
		const evSec = normalizeEventTimeSec(timeStampMs);
		const delta = evSec - this.lastFrameWallSec;
		const maxOffset = Math.max(0.004, Math.min(0.02, this.lastFrameDtSec * 0.72));
		const clampedOffset = delta < 0 ? 0 : delta > maxOffset ? maxOffset : delta;
		return simNow + clampedOffset;
	}

	private readonly onKeyDown = (e: KeyboardEvent): void => {
		if (this.destroyed) return;
		const code = e.code;
		if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
			e.preventDefault();
			if (e.repeat) return;
			this.sound.unlock();
			const starting = this.runState === 'READY';
			if (starting) {
				this.beginRunFromReady();
			} else if (this.runState === 'RESULT_FAIL' || this.runState === 'RESULT_WIN') {
				if (code === 'Space') this.restartRun();
				return;
			}
			const bit =
				code === 'Space' ? INPUT_KEY_SPACE : code === 'ArrowUp' ? INPUT_KEY_UP : INPUT_KEY_W;
			this.inputQueue.setBit(bit, true, this.mapEventToSimTime(e.timeStamp, starting));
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
		} else if (
			code === 'KeyQ' &&
			this.mode === 'practice' &&
			(this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN')
		) {
			this.placeCheckpoint();
		} else if (
			code === 'KeyE' &&
			this.mode === 'practice' &&
			(this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN')
		) {
			this.removeCheckpoint();
		}
	};

	private readonly onKeyUp = (e: KeyboardEvent): void => {
		if (this.destroyed) return;
		const code = e.code;
		if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
			const bit =
				code === 'Space' ? INPUT_KEY_SPACE : code === 'ArrowUp' ? INPUT_KEY_UP : INPUT_KEY_W;
			this.inputQueue.setBit(bit, false, this.mapEventToSimTime(e.timeStamp, false));
			if (!this.inputQueue.isHoldingLive() && this.runState === 'PLAYING') {
				this.sound.playTap(false);
			}
		}
	};

	private readonly onPointerDown = (e: PointerEvent): void => {
		if (this.destroyed) return;
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		this.sound.unlock();
		const starting = this.runState === 'READY';
		if (starting) {
			this.beginRunFromReady();
		} else if (this.runState === 'RESULT_FAIL') {
			if (performance.now() - this.resultShownAtMs >= 200) {
				this.restartRun();
			}
			return;
		} else if (this.runState === 'RESULT_WIN') {
			return;
		}
		const bit = e.pointerType === 'touch' ? INPUT_TOUCH : INPUT_MOUSE;
		this.inputQueue.setBit(bit, true, this.mapEventToSimTime(e.timeStamp, starting));
		this.sound.playTap(true);
	};

	private readonly onPointerUp = (e: PointerEvent): void => {
		if (this.destroyed) return;
		const bit = e.pointerType === 'touch' ? INPUT_TOUCH : INPUT_MOUSE;
		this.inputQueue.setBit(bit, false, this.mapEventToSimTime(e.timeStamp, false));
	};

	private readonly onBlur = (): void => {
		if (this.destroyed) return;
		this.inputQueue.clearAll(this.accumulator.getSimTimeSec());
		if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
			this.pause();
		}
	};

	private readonly onVisibilityChange = (): void => {
		if (this.destroyed || !document.hidden) return;
		this.inputQueue.clearAll(this.accumulator.getSimTimeSec());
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
		const now = performance.now();
		this.lastFrameMs = now;
		this.lastFrameWallSec = now / 1000;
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
		this.lastFrameWallSec = performance.now() / 1000;
		if (rawDt > 0.002 && rawDt < 0.05) {
			this.lastFrameDtSec = this.lastFrameDtSec * 0.75 + rawDt * 0.25;
		}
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
				this.resultShownAtMs = performance.now();
				this.emitHud(true);
				this.menus?.showCrash(
					this.currentLevel.name,
					this.crashPct,
					this.sim.getMeters(),
					this.mode,
					this.lastRunEarned,
					this.attempt,
					this.endlessBestMeters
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
				this.accumulator.reset(0);
				this.inputQueue.clearAll(0);
				this.lastFrameWallSec = performance.now() / 1000;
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
				let aliveCount = 0;
				for (let i = 0; i < this.raceAi.ghosts.length; i += 1) {
					if (this.raceAi.ghosts[i].alive) aliveCount += 1;
				}
				if (aliveCount < this.lastAliveGhosts) {
					this.sound.playRaceRivalCrash();
				}
				this.lastAliveGhosts = aliveCount;
			}
			this.hooks.onFixedStep?.(this.sim, fixedDt);

			if (ev.directionChanged || ev.slideChanged) {
				this.scene?.pushTrailCorner(this.sim.currX, this.sim.currY);
			}
			if (ev.diamondsPicked > 0) {
				this.handlePickedDiamonds(ev.pickedDiamondIds);
			}
			if (ev.starCoinsPicked > 0) {
				this.handlePickedStarCoins(ev.pickedStarCoinIds);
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

		if (this.mode === 'endless' && this.runState === 'PLAYING') {
			this.syncEndlessBuffer();
		}
		if (this.runState === 'PLAYING') {
			this.sound.tickBgm(
				this.sim.elapsedLevelTime,
				this.currentLevel.bpm,
				this.currentLevel.worldId
			);
		}

		const isSlidingActive = this.sim.isSliding && this.runState === 'PLAYING';
		this.sound.setSliding(isSlidingActive);
		if (isSlidingActive) {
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

	private handlePickedDiamonds(ids: readonly string[]): void {
		let awarded = 0;
		for (let i = 0; i < ids.length; i += 1) {
			const id = ids[i];
			this.collectedDiamondIds.add(id);
			this.scene?.setDiamondCollected(id, true);
			if (this.mode === 'endless') {
				awarded += 5;
			} else if (this.mode === 'classic') {
				const key = `${this.currentLevel.id}:${id}`;
				if (!this.saveState.claimedDiamonds[key]) {
					awarded += 10;
					this.saveState = {
						...this.saveState,
						claimedDiamonds: { ...this.saveState.claimedDiamonds, [key]: true }
					};
				}
			}
		}
		if (awarded > 0) {
			this.diamondsSession += awarded;
			this.runDiamondsPicked += 1;
			this.scene?.emitDiamond(this.sim.currX, this.sim.currY);
			this.sound.playDiamond();
		}
	}

	private handlePickedStarCoins(ids: readonly string[]): void {
		let awarded = 0;
		for (let i = 0; i < ids.length; i += 1) {
			const id = ids[i];
			this.collectedDiamondIds.add(id);
			this.scene?.setDiamondCollected(id, true);
			this.runStarCoinsPicked += 1;
			if (this.mode === 'endless') {
				awarded += 15;
			} else if (this.mode === 'classic') {
				const key = `${this.currentLevel.id}:${id}`;
				if (!this.saveState.claimedDiamonds[key]) {
					awarded += 25;
					this.saveState = {
						...this.saveState,
						claimedDiamonds: { ...this.saveState.claimedDiamonds, [key]: true }
					};
				}
			}
		}
		if (awarded > 0) {
			this.diamondsSession += awarded;
			this.scene?.emitDiamond(this.sim.currX, this.sim.currY);
			this.sound.playStarCoin();
		}
	}

	private syncEndlessBuffer(): void {
		const ev = this.endlessStream.sync(
			this.sim,
			this.scene,
			this.currentLevel.worldId,
			this.collectedDiamondIds
		);
		if (ev.biomeChanged) {
			this.sound.playPortalSpeedUp();
		}
		if (ev.milestoneLabel) {
			this.showLevelUpToast(ev.milestoneLabel);
		}
	}

	private persistSave(state: SpaceWavesSaveData): void {
		this.applySaveToRuntime(state);
		this.accountSave?.save(state);
	}

	private submitRankedScore(
		boardKey: string,
		value: number,
		meta: Readonly<Record<string, string | number | boolean>>
	): void {
		if (!this.shellCtx?.owner || this.mode === 'practice') return;
		const direction: 'asc' | 'desc' = boardKey === SW_BOARD_RACE ? 'asc' : 'desc';
		const formattedValue =
			boardKey === SW_BOARD_ENDLESS
				? `${value}m`
				: boardKey === SW_BOARD_RACE
					? `#${value}`
					: `${value}%`;
		void authState.submitGameScore(this.slug, {
			boardKey,
			direction,
			value,
			formattedValue,
			runToken: this.activeRunToken ?? undefined,
			meta
		});
		this.activeRunToken = null;
	}

	private showLevelUpToast(message: string): void {
		if (!this.rootEl || this.destroyed) return;
		if (this.toastTimer) clearTimeout(this.toastTimer);
		this.toastEl?.remove();
		const el = document.createElement('div');
		el.className = 'sw-toast';
		el.dataset.testid = 'sw-level-up-toast';
		el.textContent = message;
		this.rootEl.appendChild(el);
		this.toastEl = el;
		this.toastTimer = setTimeout(() => {
			if (this.toastEl === el) {
				el.remove();
				this.toastEl = null;
			}
			this.toastTimer = null;
		}, 3800);
	}

	private grantRunXp(
		won: boolean,
		progressPct: number,
		meters: number,
		racePlace?: number,
		isNewPb = false
	): { readonly xpGained: number; readonly unlockedLabels: readonly string[] } {
		const xpGain = computeXpForRun({
			mode: this.mode,
			difficulty: this.currentLevel.difficulty,
			progressPct,
			meters,
			diamondsPicked: this.runDiamondsPicked,
			starCoinsPicked: this.runStarCoinsPicked,
			won,
			racePlace,
			raceDifficulty: this.saveState.raceDifficulty,
			isNewPb
		});
		if (xpGain <= 0) return { xpGained: 0, unlockedLabels: [] };
		const outcome = applyRunXpAndUnlocks(this.saveState, xpGain);
		this.persistSave(outcome.state);
		const unlockNames = outcome.unlockedItems.map((u) => u.label);
		if (outcome.specialWorldUnlocked) unlockNames.push('Singularity World');
		if (outcome.nextLevel > outcome.prevLevel) {
			this.sound.playLevelUp();
			const extra = unlockNames.length > 0 ? ` · Unlocked: ${unlockNames.join(', ')}` : '';
			this.showLevelUpToast(`LEVEL UP! Pilot Lv.${outcome.nextLevel}${extra}`);
		}
		return { xpGained: outcome.xpGained, unlockedLabels: unlockNames };
	}

	private setHudVisible(visible: boolean): void {
		if (this.hud) {
			this.hud.root.style.display = visible ? 'flex' : 'none';
		}
	}

	private handleCrash(): void {
		this.crashPct = this.sim.getProgressPct();
		this.sound.playCrash();
		this.scene?.emitCrash(this.sim.currX, this.sim.currY, this.reducedFlash);
		this.inputQueue.clearAll(this.accumulator.getSimTimeSec());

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

		if (this.mode === 'classic' && this.crashPct > 0) {
			const prevBest = this.saveState.classicBestPct[this.currentLevel.id] ?? 0;
			this.lastRunEarned = this.recordClassicProgress(this.crashPct, false);
			this.grantRunXp(false, this.crashPct, 0, undefined, this.crashPct > prevBest);
			this.diamondsSession = 0;
			this.runDiamondsPicked = 0;
			this.submitRankedScore(SW_BOARD_CLASSIC, this.crashPct, {
				mode: 'classic',
				levelId: this.currentLevel.id,
				clean: false
			});
		} else if (this.mode === 'endless') {
			const meters = this.sim.getMeters();
			const nextBest = Math.max(this.saveState.endlessBestMeters, meters);
			this.lastRunEarned = this.diamondsSession;
			const nextState: SpaceWavesSaveData = {
				...this.saveState,
				diamonds: this.saveState.diamonds + this.diamondsSession,
				endlessBestMeters: nextBest
			};
			this.diamondsSession = 0;
			this.persistSave(nextState);
			this.grantRunXp(false, 0, meters);
			this.runDiamondsPicked = 0;
			if (meters > 0) {
				this.submitRankedScore(SW_BOARD_ENDLESS, meters, { mode: 'endless' });
			}
		} else {
			this.lastRunEarned = 0;
			this.runDiamondsPicked = 0;
		}

		this.freezeTimer = CRASH_FREEZE_SEC;
		this.runState = 'CRASH_FREEZE';
		if (!this.reducedFlash && this.screenShake) {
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
		this.screenShake = state.settings.screenShake;
		this.sound.setVolume(state.settings.sfxVol);
		this.sound.setMusicVolume(state.settings.musicVol);
		const arrow =
			SW_ARROW_CATALOG.find((a) => a.id === state.equipped.arrow) ?? SW_ARROW_CATALOG[0];
		const color =
			SW_COLOR_CATALOG.find((c) => c.id === state.equipped.color) ?? SW_COLOR_CATALOG[0];
		const trail =
			SW_TRAIL_CATALOG.find((t) => t.id === state.equipped.trail) ?? SW_TRAIL_CATALOG[0];
		this.scene?.setCosmetics(
			arrow.spriteKey,
			color.hex,
			color.hex,
			trail.alpha,
			trail.style,
			color.gradientStops
		);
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
		this.persistSave(nextState);
		return earned;
	}

	private computeRacePlacement(): number {
		let place = 1;
		for (let i = 0; i < this.raceAi.ghosts.length; i += 1) {
			const g = this.raceAi.ghosts[i];
			if (g.finished && g.x >= this.sim.currX) place += 1;
		}
		return Math.min(6, place);
	}

	private handleWin(): void {
		this.sound.setSliding(false);
		this.inputQueue.clearAll(this.accumulator.getSimTimeSec());
		const isClean = this.mode === 'classic';
		let earned = this.diamondsSession;
		let racePlace: number | undefined;

		let xpResult = { xpGained: 0, unlockedLabels: [] as readonly string[] };
		if (isClean) {
			const prevBest = this.saveState.classicBestPct[this.currentLevel.id] ?? 0;
			earned = this.recordClassicProgress(100, true);
			xpResult = this.grantRunXp(true, 100, 0, undefined, prevBest < 100);
			this.submitRankedScore(SW_BOARD_CLASSIC, 100, {
				mode: 'classic',
				levelId: this.currentLevel.id,
				clean: true
			});
			this.sound.playWin();
		} else if (this.mode === 'race') {
			racePlace = this.computeRacePlacement();
			const bonus = racePlace === 1 ? 100 : 25;
			earned += bonus;
			const nextState: SpaceWavesSaveData = {
				...this.saveState,
				diamonds: this.saveState.diamonds + earned,
				raceWins: this.saveState.raceWins + (racePlace === 1 ? 1 : 0)
			};
			this.persistSave(nextState);
			xpResult = this.grantRunXp(true, 100, 0, racePlace);
			this.submitRankedScore(SW_BOARD_RACE, racePlace, { mode: 'race' });
			if (racePlace === 1) this.sound.playRaceFinish();
			else this.sound.playWin();
		} else {
			this.sound.playWin();
		}

		this.diamondsSession = 0;
		this.runDiamondsPicked = 0;
		this.runState = 'RESULT_WIN';
		this.stopLoop();
		this.emitHud(true);
		const lv = levelFromXp(this.saveState.xp);
		this.menus?.showWin(
			this.currentLevel.name,
			this.mode,
			earned,
			this.attempt,
			isClean,
			racePlace,
			{
				xpGained: xpResult.xpGained,
				level: lv.level,
				progress01: lv.progress01,
				unlockedLabels: xpResult.unlockedLabels
			}
		);
	}

	private beginRunFromReady(): void {
		this.runState = 'PLAYING';
		this.runStartMs = performance.now();
		this.lastFrameWallSec = this.runStartMs / 1000;
		this.accumulator.reset(0);
		this.inputQueue.clearAll(0);
		this.scene?.resetTrail(this.sim.currX, this.sim.currY);
		if (this.shellCtx?.owner && this.mode !== 'practice') {
			const boardKey =
				this.mode === 'endless'
					? SW_BOARD_ENDLESS
					: this.mode === 'race'
						? SW_BOARD_RACE
						: SW_BOARD_CLASSIC;
			void authState.requestRunToken(this.slug, boardKey).then((tok) => {
				if (!this.destroyed) this.activeRunToken = tok;
			});
		}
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
			sfxVol: this.saveState.settings.sfxVol,
			endlessBestMeters: this.endlessBestMeters,
			progressPct: this.sim.getProgressPct(),
			practiceFlagsLeft: this.practiceFlagsLeft
		};
	}

	private loadNextClassicStage(): void {
		const idx = this.menuLevels.findIndex((l) => l.id === this.currentLevel.id);
		const next = idx >= 0 && idx + 1 < this.menuLevels.length ? this.menuLevels[idx + 1] : null;
		if (next) this.loadLevel(next, 'classic');
		else this.openMenu();
	}

	private hideAllSubOverlays(): void {
		this.menus?.hide();
		this.shop?.hide();
		this.skinWardrobe?.hide();
		this.giftOverlay?.hide();
		this.settingsOverlay?.hide();
		this.dashboard?.hide();
	}

	public openDashboard(): void {
		if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
			this.pause();
		}
		this.runState = 'MENU';
		this.dashboardVisible = true;
		this.stopLoop();
		this.hideAllSubOverlays();
		this.setHudVisible(false);
		this.sound.setPaused(false);
		this.sound.setSliding(false);
		this.sound.playMusicForContext('menu');
		this.scene?.clearFx();
		this.scene?.previewPalette(getDashboardPalette(this.saveState.settings.themeId));
		this.dashboard?.show(this.saveState, this.lastClassicLevel.name);
		this.renderStatic();
		this.emitHud(true);
	}

	private openSkinWardrobe(tab?: 'arrows' | 'trails' | 'colors'): void {
		this.dashboardVisible = false;
		this.hideAllSubOverlays();
		this.setHudVisible(false);
		if (tab) this.skinWardrobe?.setTab(tab);
		this.skinWardrobe?.show(this.saveState);
	}

	private openShopStore(tab?: 'arrows' | 'trails' | 'colors'): void {
		this.dashboardVisible = false;
		this.hideAllSubOverlays();
		this.setHudVisible(false);
		if (tab) this.shop?.setTab(tab);
		this.shop?.show(this.saveState);
	}

	private openGiftWheel(): void {
		this.dashboardVisible = false;
		this.hideAllSubOverlays();
		this.setHudVisible(false);
		this.giftOverlay?.show(this.saveState);
	}

	private openSettings(): void {
		this.dashboardVisible = false;
		this.hideAllSubOverlays();
		this.setHudVisible(false);
		this.settingsOverlay?.show(this.saveState);
	}

	private cycleRaceDifficulty(dir: -1 | 1): void {
		const order: readonly RaceDifficulty[] = ['easy', 'medium', 'hard'];
		const idx = order.indexOf(this.saveState.raceDifficulty);
		const nextDiff = order[(idx + dir + order.length) % order.length];
		const next: SpaceWavesSaveData = { ...this.saveState, raceDifficulty: nextDiff };
		this.persistSave(next);
		if (this.dashboardVisible) {
			this.dashboard?.show(this.saveState, this.lastClassicLevel.name);
		}
	}

	public openMenu(): void {
		if (this.runState === 'PLAYING' || this.runState === 'RESUME_COUNTDOWN') {
			this.pause();
		}
		this.runState = 'MENU';
		this.dashboardVisible = false;
		this.stopLoop();
		this.dashboard?.hide();
		this.shop?.hide();
		this.skinWardrobe?.hide();
		this.setHudVisible(false);
		this.sound.setSliding(false);
		this.sound.playMusicForContext('menu');
		this.menus?.showStages(this.getMenuViewModel());
		this.emitHud(true);
	}

	public loadLevel(level: LevelDef, mode: GameMode = 'classic'): void {
		const isEndless = mode === 'endless';
		const target = isEndless
			? ENDLESS_BASE_LEVEL
			: level.id === 'endless'
				? this.lastClassicLevel
				: level;
		if (!isEndless) this.lastClassicLevel = target;
		this.currentLevel = target;
		this.mode = mode;
		this.attempt = 1;
		this.practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
		this.diamondsSession = 0;
		this.lastRunEarned = 0;
		this.crashPct = 0;
		this.collectedDiamondIds.clear();
		this.sim.loadLevel(target, isEndless);
		this.accumulator.reset(0);
		this.inputQueue.clearAll(0);
		this.sound.resetBgmClock();
		this.lastFrameWallSec = performance.now() / 1000;
		this.scene?.setLevel(target, getWorldTheme(target.worldId, target.themePaletteId), isEndless);
		if (isEndless) {
			this.endlessStream.reset(Date.now() & 0xfffffff, 14);
			this.syncEndlessBuffer();
		} else {
			this.hideAlreadyClaimedClassicDiamonds();
		}
		if (mode === 'race') {
			this.raceAi.reset(target, Date.now() & 0xfffffff, this.saveState.raceDifficulty);
			this.lastAliveGhosts = this.raceAi.ghosts.length;
			this.scene?.syncGhosts(this.raceAi.ghosts);
		} else {
			this.raceAi.stop();
			this.lastAliveGhosts = 0;
			this.scene?.syncGhosts([]);
		}
		this.sound.setPaused(false);
		this.sound.setSliding(false);
		this.sound.playMusicForContext(
			mode === 'endless'
				? 'endless'
				: mode === 'race'
					? 'race'
					: target.worldId === 'special'
						? 'special'
						: target.worldId === 'world3'
							? 'world3'
							: target.worldId === 'world2'
								? 'world2'
								: 'world1'
		);
		this.dashboardVisible = false;
		this.dashboard?.hide();
		this.menus?.hide();
		this.shop?.hide();
		this.skinWardrobe?.hide();
		this.setHudVisible(true);
		this.runDiamondsPicked = 0;
		this.runStarCoinsPicked = 0;
		this.runState = 'READY';
		this.stopLoop();
		this.renderStatic();
		this.emitHud(true);
	}

	private hideAlreadyClaimedClassicDiamonds(): void {
		if (this.mode !== 'classic') return;
		const prefix = `${this.currentLevel.id}:`;
		for (const obs of this.currentLevel.obstacles) {
			if (obs.type === 'diamond' && this.saveState.claimedDiamonds[`${prefix}${obs.id}`]) {
				this.scene?.setDiamondCollected(obs.id, true);
			}
		}
	}

	public restartRun(): void {
		const isEndless = this.mode === 'endless';
		this.attempt += 1;
		this.crashPct = 0;
		this.diamondsSession = 0;
		this.lastRunEarned = 0;
		this.practiceFlagsLeft = PRACTICE_DEFAULT_FLAGS;
		this.collectedDiamondIds.clear();
		this.sim.loadLevel(this.currentLevel, isEndless);
		this.accumulator.reset(0);
		this.inputQueue.clearAll(0);
		this.sound.resetBgmClock();
		this.lastFrameWallSec = performance.now() / 1000;
		this.scene?.resetDiamonds();
		this.scene?.resetTrail(0, this.currentLevel.spawnY);
		this.scene?.setCheckpoints([]);
		if (isEndless) {
			this.endlessStream.reset((Date.now() + this.attempt * 17) & 0xfffffff, 14);
			this.syncEndlessBuffer();
		} else {
			this.hideAlreadyClaimedClassicDiamonds();
		}
		if (this.mode === 'race') {
			this.raceAi.reset(
				this.currentLevel,
				(Date.now() + this.attempt * 31) & 0xfffffff,
				this.saveState.raceDifficulty
			);
			this.lastAliveGhosts = this.raceAi.ghosts.length;
			this.scene?.syncGhosts(this.raceAi.ghosts);
		} else {
			this.raceAi.stop();
			this.lastAliveGhosts = 0;
			this.scene?.syncGhosts([]);
		}
		this.sound.setPaused(false);
		this.sound.setSliding(false);
		this.menus?.hide();
		this.shop?.hide();
		this.skinWardrobe?.hide();
		this.setHudVisible(true);
		this.runDiamondsPicked = 0;
		this.runStarCoinsPicked = 0;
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
		this.sound.playCheckpointUndo();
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
			pbPct: this.classicBestPct[this.currentLevel.id] ?? 0,
			racePositions: this.mode === 'race' ? [...this.raceAi.progressOut] : undefined
		};
		const key = `${snap.runState}|${snap.mode}|${snap.levelId}|${snap.progressPct}|${snap.meters}|${snap.attempt}|${snap.practiceFlagsLeft}|${snap.practiceCheckpoints}|${snap.diamondsSession}|${snap.countdownSec}|${snap.pbPct ?? 0}`;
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
			onStartEndless: () => this.loadLevel(ENDLESS_BASE_LEVEL, 'endless'),
			onStartRace: (level) => {
				const raceTarget =
					level.id === 'endless'
						? (this.menuLevels.find((l) => l.raceCenterline && l.raceCenterline.length >= 2) ??
							this.lastClassicLevel)
						: level;
				this.loadLevel(raceTarget, 'race');
			},
			onUnlockWorld: (worldId) => {
				const next = unlockSpecialWorld(this.saveState, worldId);
				if (next) {
					this.persistSave(next);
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
				this.persistSave(next);
				if (this.runState === 'PAUSED') this.menus?.showPause(this.getMenuViewModel());
			},
			onSetSfxVolume: (vol) => {
				const next: SpaceWavesSaveData = {
					...this.saveState,
					settings: { ...this.saveState.settings, sfxVol: vol }
				};
				this.persistSave(next);
			},
			onResume: () => this.resume(),
			onRetry: () => this.restartRun(),
			onOpenStages: () => this.openMenu(),
			onGoHome: () => this.openDashboard(),
			onNextStage: () => this.loadNextClassicStage(),
			onOpenShop: () => this.openShopStore()
		});
		this.dashboard = new SpaceWavesDashboard({
			onStartClassic: () => this.loadLevel(this.lastClassicLevel, 'classic'),
			onOpenStages: () => this.openMenu(),
			onStartEndless: () => this.loadLevel(ENDLESS_BASE_LEVEL, 'endless'),
			onStartRace: () => {
				const raceTarget =
					this.lastClassicLevel.raceCenterline && this.lastClassicLevel.raceCenterline.length >= 2
						? this.lastClassicLevel
						: (this.menuLevels.find((l) => l.raceCenterline && l.raceCenterline.length >= 2) ??
							this.lastClassicLevel);
				this.loadLevel(raceTarget, 'race');
			},
			onCycleRaceDifficulty: (dir) => this.cycleRaceDifficulty(dir),
			onOpenShop: () => this.openShopStore(),
			onOpenSkin: () => this.openSkinWardrobe(),
			onOpenGift: () => this.openGiftWheel(),
			onOpenSettings: () => this.openSettings()
		});
		this.giftOverlay = new SpaceWavesGiftOverlay({
			onClaimSpin: () => {
				const res = claimDailyWheel(this.saveState, Math.random());
				if (!res) return null;
				this.persistSave(res.state);
				this.emitHud(true);
				return { awarded: res.awarded, state: this.saveState };
			},
			onTick: () => this.sound.playWheelTick(),
			onSpinComplete: () => this.sound.playShopUnlock(),
			onClose: () => this.openDashboard()
		});
		this.settingsOverlay = new SpaceWavesSettingsOverlay({
			onSetMusicVol: (vol) => {
				this.persistSave({
					...this.saveState,
					settings: { ...this.saveState.settings, musicVol: vol }
				});
			},
			onSetSfxVol: (vol) => {
				this.persistSave({
					...this.saveState,
					settings: { ...this.saveState.settings, sfxVol: vol }
				});
			},
			onToggleShake: () => {
				this.persistSave({
					...this.saveState,
					settings: {
						...this.saveState.settings,
						screenShake: !this.saveState.settings.screenShake
					}
				});
				this.settingsOverlay?.show(this.saveState);
			},
			onToggleReducedFlash: () => {
				this.persistSave({
					...this.saveState,
					settings: {
						...this.saveState.settings,
						reducedFlash: !this.saveState.settings.reducedFlash
					}
				});
				this.settingsOverlay?.show(this.saveState);
			},
			onSelectTheme: (themeId) => {
				this.persistSave({
					...this.saveState,
					settings: { ...this.saveState.settings, themeId }
				});
				this.scene?.previewPalette(getDashboardPalette(themeId));
				this.renderStatic();
				this.settingsOverlay?.show(this.saveState);
			},
			onClose: () => this.openDashboard()
		});
		this.skinWardrobe = new SpaceWavesSkinWardrobe({
			onEquipOwned: (category, itemId) => {
				const next = equipOwnedCosmetic(this.saveState, category, itemId);
				if (next) {
					this.persistSave(next);
					this.skinWardrobe?.show(this.saveState);
					this.emitHud(true);
				}
			},
			onOpenShop: (tab) => this.openShopStore(tab),
			onBack: () => this.openDashboard()
		});
		this.shop = new SpaceWavesShop({
			onPurchaseOrEquip: (category, itemId) => {
				const next = purchaseOrEquipCosmetic(this.saveState, category, itemId);
				if (next) {
					this.persistSave(next);
					this.sound.playShopUnlock();
					this.shop?.show(this.saveState);
					this.emitHud(true);
				}
			},
			onSpinDailyWheel: () => {
				const res = claimDailyWheel(this.saveState, Math.random());
				if (res) {
					this.persistSave(res.state);
					this.shop?.show(this.saveState, `Daily Wheel: +${res.awarded} ◆!`);
					this.emitHud(true);
				}
			},
			onOpenSkin: (tab) => this.openSkinWardrobe(tab),
			onClose: () => {
				this.shop?.hide();
				this.openDashboard();
			}
		});
		rootEl.append(
			this.hud.root,
			this.dashboard.root,
			this.menus.root,
			this.shop.root,
			this.skinWardrobe.root,
			this.giftOverlay.root,
			this.settingsOverlay.root
		);

		onProgress?.(75);
		this.sound.attach();
		this.accountSave = createAccountStateController<SpaceWavesSaveData>(
			spaceWavesSaveDescriptor,
			ctx.owner,
			() => !this.destroyed
		);
		this.applySaveToRuntime(this.accountSave.load());
		if (ctx.owner) {
			void this.accountSave.sync().then((synced) => {
				if (this.destroyed || !synced) return;
				this.applySaveToRuntime(synced);
				if (this.dashboardVisible) {
					this.dashboard?.show(this.saveState, this.lastClassicLevel.name);
				}
				this.emitHud(true);
			});
		}
		this.loadLevel(DEFAULT_LEVEL, 'classic');
		this.openDashboard();
		this.bindListeners();

		void loadAllClassicLevels().then((levels) => {
			if (this.destroyed || levels.length === 0) return;
			this.menuLevels = levels;
			if (this.runState === 'MENU' && !this.dashboardVisible) {
				this.menus?.showStages(this.getMenuViewModel());
			}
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
		this.sound.setPaused(true);
		this.inputQueue.clearAll(this.accumulator.getSimTimeSec());
		this.stopLoop();
		this.menus?.showPause(this.getMenuViewModel());
		this.emitHud(true);
	}

	public resume(): void {
		if (this.runState !== 'PAUSED' || this.destroyed) return;
		this.menus?.hide();
		this.runState = this.prevStateBeforePause;
		this.sound.setPaused(false);
		this.accumulator.reset(0);
		this.inputQueue.clearAll(0);
		this.lastFrameWallSec = performance.now() / 1000;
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
		this.accountSave = null;
		if (this.toastTimer) {
			clearTimeout(this.toastTimer);
			this.toastTimer = null;
		}
		this.toastEl?.remove();
		this.toastEl = null;
		this.hud?.destroy();
		this.hud = null;
		this.dashboard?.destroy();
		this.dashboard = null;
		this.menus?.destroy();
		this.menus = null;
		this.shop?.destroy();
		this.shop = null;
		this.skinWardrobe?.destroy();
		this.skinWardrobe = null;
		this.giftOverlay?.destroy();
		this.giftOverlay = null;
		this.settingsOverlay?.destroy();
		this.settingsOverlay = null;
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
