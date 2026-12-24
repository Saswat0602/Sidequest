import {
	createInitialGhosts,
	evaluateHouseRelease,
	frightenActiveGhosts,
	type GhostStepContext,
	resetGhostSlot,
	reverseActiveGhosts,
	stepSingleGhost
} from '#lib/games/pacman/ai/ghost-stepper.js';
import {
	CELL_DOT,
	CELL_EMPTY,
	CELL_POWER,
	createMazeGrid,
	PACMAN_COLS,
	PACMAN_ROWS
} from '#lib/games/pacman/game/maze.js';
import type { PacmanMazeId } from '#lib/games/pacman/game/maze-variants.js';
import {
	createInitialFreezeInfo,
	createInitialFruitState,
	createInitialPacEntity,
	findPacGhostCollision,
	resetPacEntity,
	spawnBonusFruit,
	stepFruitEntity,
	stepPacMovement
} from '#lib/games/pacman/game/pac-stepper.js';
import {
	getElroyThresholds,
	getFrightDuration,
	getFruitForLevel,
	getWaveSchedule,
	PACMAN_DEATH_ANIM_DURATION_SEC,
	PACMAN_EXTRA_LIFE_SCORE,
	PACMAN_FREEZE_GHOST_EAT_SEC,
	PACMAN_INTRO_DURATION_SEC,
	PACMAN_LEVEL_CLEAR_DURATION_SEC,
	PACMAN_READY_LEVEL_DURATION_SEC,
	PACMAN_READY_RESPAWN_DURATION_SEC
} from '#lib/games/pacman/game/rules.js';
import {
	computeActiveSiren,
	createEmptyStepEvents,
	createHudSnapshotBuffer,
	resetStepEvents,
	writeEatFreezeInfo,
	writeHudSnapshot
} from '#lib/games/pacman/game/snapshot.js';
import type {
	Direction,
	FreezeInfoState,
	FruitId,
	FruitPopupState,
	FruitState,
	GamePhase,
	GhostEntity,
	PacmanHudSnapshot,
	PacmanStepEvents,
	PacEntity,
	WaveMode,
	WaveSegment
} from '#lib/games/pacman/game/types.js';
import { createSeededRng } from '#lib/platform/seed.js';

interface MutableGhostStepContext extends GhostStepContext {
	level: number;
	globalMode: WaveMode;
	frightActive: boolean;
	elroyLevel: 0 | 1 | 2;
	rng: () => number;
}

/**
 * Pure deterministic 60 Hz Pac-Man simulation (zero DOM, Canvas, Svelte, or hot-path GC).
 */
export class PacmanSimulation {
	readonly grid = new Uint8Array(PACMAN_COLS * PACMAN_ROWS);
	readonly pac: PacEntity = createInitialPacEntity();
	readonly ghosts: [GhostEntity, GhostEntity, GhostEntity, GhostEntity] = createInitialGhosts(1);
	readonly fruit: FruitState = createInitialFruitState();
	readonly fruitPopup: FruitPopupState = { active: false, pts: 0, timer: 0 };
	readonly freezeInfo: FreezeInfoState = createInitialFreezeInfo();
	readonly fruitHistory: FruitId[] = [];

	phase: GamePhase = 'MENU';
	phaseBeforePause: GamePhase = 'PLAYING';
	mazeId: PacmanMazeId = 'classic';
	score = 0;
	lives = 3;
	extraLifeAwarded = false;
	level = 1;
	totalDots = 244;
	dotsEatenLevel = 0;
	remainingDots = 244;
	dotsEatenRun = 0;
	ghostsEatenRun = 0;
	fruitsEatenRun = 0;
	time = 0;
	stateTimer = 0;
	deathProgress = 0;
	clearFlash = 0;
	frightTimer = 0;
	ghostChain = 0;
	freezeTimer = 0;
	idleDotTimer = 0;
	waveIdx = 0;
	waves: readonly WaveSegment[] = getWaveSchedule(1);
	waveTimer = 7;
	globalMode: WaveMode = 'SCATTER';
	useGlobalCounter = false;
	globalDots = 0;
	elroySuspended = false;

	private rng: () => number;
	private wakaAlternate = false;
	private readonly ghostCtx: MutableGhostStepContext;
	private readonly events: PacmanStepEvents = createEmptyStepEvents();

	constructor(seed = 0x1980_0522) {
		this.rng = createSeededRng(seed);
		this.ghostCtx = {
			grid: this.grid,
			pac: this.pac,
			blinky: this.ghosts[0],
			level: 1,
			globalMode: 'SCATTER',
			frightActive: false,
			elroyLevel: 0,
			rng: this.rng
		};
		this.resetToAttract();
	}

	resetToAttract(mazeId?: PacmanMazeId): void {
		if (mazeId !== undefined) this.mazeId = mazeId;
		this.initRunState('MENU');
	}

	setMaze(mazeId: PacmanMazeId): void {
		this.mazeId = mazeId;
		if (this.phase === 'MENU') {
			this.initRunState('MENU');
		}
	}

	startNewGame(seed?: number, mazeId?: PacmanMazeId): void {
		if (seed !== undefined) this.rng = createSeededRng(seed);
		if (mazeId !== undefined) this.mazeId = mazeId;
		this.initRunState('INTRO');
	}

	private initRunState(initialPhase: 'MENU' | 'INTRO'): void {
		const parsed = createMazeGrid(this.grid, this.mazeId);
		this.totalDots = parsed.totalDots;
		this.remainingDots = parsed.totalDots;
		this.dotsEatenLevel = 0;
		this.dotsEatenRun = 0;
		this.ghostsEatenRun = 0;
		this.fruitsEatenRun = 0;
		this.score = 0;
		this.lives = 3;
		this.extraLifeAwarded = false;
		this.level = 1;
		this.time = 0;
		this.stateTimer = initialPhase === 'INTRO' ? PACMAN_INTRO_DURATION_SEC : 0;
		this.deathProgress = 0;
		this.clearFlash = 0;
		this.fruit.active = false;
		this.fruitPopup.active = false;
		this.freezeInfo.active = false;
		this.fruitHistory.length = 0;
		this.fruitHistory.push(getFruitForLevel(1).id);
		this.resetPositions(false);
		this.phase = initialPhase;
		this.phaseBeforePause = initialPhase === 'INTRO' ? 'INTRO' : 'PLAYING';
	}

	queueDirection(dir: Direction): void {
		if (dir !== 'NONE') this.pac.nextDir = dir;
	}

	pause(): boolean {
		if (this.phase === 'INTRO' || this.phase === 'READY' || this.phase === 'PLAYING') {
			this.phaseBeforePause = this.phase;
			this.phase = 'PAUSED';
			return true;
		}
		return false;
	}

	resume(): boolean {
		if (this.phase !== 'PAUSED') return false;
		this.phase = this.phaseBeforePause;
		return true;
	}

	beginFrameEvents(): void {
		resetStepEvents(this.events);
	}

	readEvents(): PacmanStepEvents {
		this.events.activeSiren = computeActiveSiren(
			this.phase,
			this.ghosts,
			this.frightTimer,
			this.remainingDots
		);
		return this.events;
	}

	getElroyLevel(): 0 | 1 | 2 {
		if (this.elroySuspended) return 0;
		const th = getElroyThresholds(this.level);
		if (this.remainingDots <= th.e2) return 2;
		if (this.remainingDots <= th.e1) return 1;
		return 0;
	}

	createSnapshotBuffer(): PacmanHudSnapshot {
		const buf = createHudSnapshotBuffer(this.ghosts);
		this.readSnapshot(buf);
		return buf;
	}

	readSnapshot(out: PacmanHudSnapshot): void {
		writeHudSnapshot(out, this, this.getElroyLevel(), this.ghosts);
	}

	private resetPositions(afterDeath: boolean): void {
		resetPacEntity(this.pac, afterDeath);
		for (let i = 0; i < 4; i += 1) resetGhostSlot(this.ghosts[i], this.level);
		this.frightTimer = 0;
		this.ghostChain = 0;
		this.freezeTimer = 0;
		this.freezeInfo.active = false;
		this.idleDotTimer = 0;
		this.waveIdx = 0;
		this.waves = getWaveSchedule(this.level);
		this.waveTimer = this.waves[0].dur;
		this.globalMode = this.waves[0].mode;
		this.useGlobalCounter = afterDeath;
		this.globalDots = 0;
		this.elroySuspended = afterDeath;
	}

	private startNextLevel(): void {
		this.level += 1;
		const parsed = createMazeGrid(this.grid, this.mazeId);
		this.totalDots = parsed.totalDots;
		this.dotsEatenLevel = 0;
		this.remainingDots = parsed.totalDots;
		this.fruit.active = false;
		this.fruitPopup.active = false;
		this.fruitHistory.push(getFruitForLevel(this.level).id);
		if (this.fruitHistory.length > 7) this.fruitHistory.shift();
		this.resetPositions(false);
		this.phase = 'READY';
		this.stateTimer = PACMAN_READY_LEVEL_DURATION_SEC;
	}

	private addScore(pts: number): void {
		this.score += pts;
		if (!this.extraLifeAwarded && this.score >= PACMAN_EXTRA_LIFE_SCORE) {
			this.extraLifeAwarded = true;
			this.lives += 1;
			this.events.earnedExtraLife = true;
		}
	}

	private checkGhostHouseRelease(): void {
		const res = evaluateHouseRelease(this.ghosts, this.useGlobalCounter, this.globalDots);
		if (res.disableGlobal) this.useGlobalCounter = false;
		if (res.clearElroySuspend) this.elroySuspended = false;
	}

	private consumeCell(col: number, row: number): void {
		const idx = row * PACMAN_COLS + col;
		const cell = this.grid[idx];
		if (cell !== CELL_DOT && cell !== CELL_POWER) return;

		this.grid[idx] = CELL_EMPTY;
		this.dotsEatenLevel += 1;
		this.dotsEatenRun += 1;
		this.remainingDots -= 1;
		this.idleDotTimer = 0;

		if (cell === CELL_DOT) {
			this.addScore(10);
			this.pac.pauseFrames = 1;
			this.wakaAlternate = !this.wakaAlternate;
			this.events.ateDots += 1;
			this.events.wakaFlip = this.wakaAlternate;
		} else {
			this.addScore(50);
			this.pac.pauseFrames = 3;
			this.events.atePowerPellet = true;
			this.activateFrightMode();
		}

		if (this.useGlobalCounter) this.globalDots += 1;
		else {
			for (let i = 0; i < 4; i += 1) {
				if (this.ghosts[i].state === 'HOUSE') {
					this.ghosts[i].dotCount += 1;
					break;
				}
			}
		}
		this.checkGhostHouseRelease();

		if (this.dotsEatenLevel === 70 || this.dotsEatenLevel === 170) {
			spawnBonusFruit(this.fruit, this.level);
		}
		if (this.remainingDots <= 0) {
			this.phase = 'LEVEL_CLEAR';
			this.stateTimer = PACMAN_LEVEL_CLEAR_DURATION_SEC;
			this.clearFlash = 0;
			this.events.levelCleared = true;
		}
	}

	private activateFrightMode(): void {
		const fDur = getFrightDuration(this.level);
		this.ghostChain = 0;
		if (fDur <= 0) {
			reverseActiveGhosts(this.ghosts);
			return;
		}
		this.frightTimer = fDur;
		frightenActiveGhosts(this.ghosts);
	}

	private updateTimers(dt: number): void {
		if (this.fruitPopup.active) {
			this.fruitPopup.timer -= dt;
			if (this.fruitPopup.timer <= 0) this.fruitPopup.active = false;
		}
		if (this.frightTimer > 0) {
			this.frightTimer = Math.max(0, this.frightTimer - dt);
			if (this.frightTimer <= 0) {
				for (let i = 0; i < 4; i += 1) {
					if (this.ghosts[i].state === 'FRIGHT') this.ghosts[i].state = 'NORMAL';
				}
			}
		} else {
			this.waveTimer -= dt;
			if (this.waveTimer <= 0 && this.waveIdx < this.waves.length - 1) {
				this.waveIdx += 1;
				this.globalMode = this.waves[this.waveIdx].mode;
				this.waveTimer = this.waves[this.waveIdx].dur;
				reverseActiveGhosts(this.ghosts);
			}
		}

		this.idleDotTimer += dt;
		const idleLimit = this.level >= 5 ? 3.0 : 4.0;
		if (this.idleDotTimer >= idleLimit) {
			this.idleDotTimer = 0;
			for (let i = 0; i < 4; i += 1) {
				if (this.ghosts[i].state === 'HOUSE') {
					this.ghosts[i].state = 'EXITING';
					if (this.ghosts[i].id === 'clyde') this.elroySuspended = false;
					break;
				}
			}
		}
	}

	private checkCollisions(): void {
		const hit = findPacGhostCollision(this.pac, this.ghosts);
		if (hit === null) return;
		if (hit === 'died') {
			this.phase = 'DYING';
			this.deathProgress = 0;
			this.events.died = true;
			return;
		}
		hit.state = 'EATEN';
		this.ghostChain += 1;
		this.ghostsEatenRun += 1;
		const pts = 200 * (1 << Math.min(3, this.ghostChain - 1));
		this.addScore(pts);
		this.freezeTimer = PACMAN_FREEZE_GHOST_EAT_SEC;
		writeEatFreezeInfo(this.freezeInfo, hit, pts);
		this.events.ateGhostPts += pts;
	}

	step(dt: number): void {
		this.time += dt;
		if (this.phase === 'MENU' || this.phase === 'PAUSED' || this.phase === 'GAME_OVER') return;
		if (this.phase === 'INTRO' || this.phase === 'READY') {
			this.stateTimer -= dt;
			if (this.stateTimer <= 0) this.phase = 'PLAYING';
			return;
		}
		if (this.phase === 'DYING') {
			this.deathProgress += dt / (PACMAN_DEATH_ANIM_DURATION_SEC / 1.2);
			if (this.deathProgress >= 1.2) {
				this.lives -= 1;
				if (this.lives <= 0) {
					this.phase = 'GAME_OVER';
					this.events.gameOver = true;
				} else {
					this.resetPositions(true);
					this.phase = 'READY';
					this.stateTimer = PACMAN_READY_RESPAWN_DURATION_SEC;
				}
			}
			return;
		}
		if (this.phase === 'LEVEL_CLEAR') {
			this.stateTimer -= dt;
			this.clearFlash += dt * 7;
			if (this.stateTimer <= 0) this.startNextLevel();
			return;
		}
		if (this.freezeTimer > 0) {
			this.freezeTimer -= dt;
			if (this.freezeTimer <= 0) this.freezeInfo.active = false;
			return;
		}

		const stepDt = this.mazeId === 'speed' ? dt * 1.15 : dt;
		this.updateTimers(stepDt);
		this.checkGhostHouseRelease();

		if (stepPacMovement(this.pac, this.grid, this.level, this.frightTimer > 0, stepDt)) {
			const pc = Math.floor(this.pac.x);
			const pr = Math.floor(this.pac.y);
			if (pc >= 0 && pc < PACMAN_COLS && pr >= 0 && pr < PACMAN_ROWS) this.consumeCell(pc, pr);
			const fruitPts = stepFruitEntity(this.pac, this.fruit, this.fruitPopup, stepDt);
			if (fruitPts > 0) {
				this.addScore(fruitPts);
				this.fruitsEatenRun += 1;
				this.events.ateFruitPts += fruitPts;
			}
		}
		if (this.phase !== 'PLAYING') return;

		this.ghostCtx.level = this.level;
		this.ghostCtx.globalMode = this.globalMode;
		this.ghostCtx.frightActive = this.frightTimer > 0;
		this.ghostCtx.elroyLevel = this.getElroyLevel();
		this.ghostCtx.rng = this.rng;
		for (let i = 0; i < 4; i += 1) {
			if (stepSingleGhost(this.ghosts[i], stepDt, this.ghostCtx)) this.elroySuspended = false;
		}
		this.checkCollisions();
	}
}
