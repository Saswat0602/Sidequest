import { PACMAN_TILE } from '#lib/games/pacman/game/maze.js';
import type {
	FreezeInfoState,
	FruitId,
	GamePhase,
	GhostEntity,
	PacmanHudSnapshot,
	PacmanStepEvents,
	SirenTier
} from '#lib/games/pacman/game/types.js';

export const PACMAN_FRUIT_COLORS: Readonly<Record<FruitId, string>> = {
	cherry: '#d94440',
	strawberry: '#d94466',
	orange: '#d9843b',
	apple: '#c93430',
	melon: '#2ea86a',
	galaxian: '#ecc94b',
	bell: '#ecc94b',
	key: '#4eaec9'
};

export function createHudSnapshotBuffer(
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity]
): PacmanHudSnapshot {
	return {
		phase: 'MENU',
		score: 0,
		lives: 3,
		level: 1,
		globalMode: 'SCATTER',
		frightTimer: 0,
		waveTimer: 7,
		remainingDots: 244,
		totalDots: 244,
		dotsEatenRun: 0,
		ghostsEatenRun: 0,
		fruitsEatenRun: 0,
		useGlobalCounter: false,
		globalDots: 0,
		elroyLevel: 0,
		elroySuspended: false,
		ghosts: [
			{
				id: 'blinky',
				name: 'BLINKY',
				color: ghosts[0].color,
				state: ghosts[0].state,
				targetX: ghosts[0].targetX,
				targetY: ghosts[0].targetY
			},
			{
				id: 'pinky',
				name: 'PINKY',
				color: ghosts[1].color,
				state: ghosts[1].state,
				targetX: ghosts[1].targetX,
				targetY: ghosts[1].targetY
			},
			{
				id: 'inky',
				name: 'INKY',
				color: ghosts[2].color,
				state: ghosts[2].state,
				targetX: ghosts[2].targetX,
				targetY: ghosts[2].targetY
			},
			{
				id: 'clyde',
				name: 'CLYDE',
				color: ghosts[3].color,
				state: ghosts[3].state,
				targetX: ghosts[3].targetX,
				targetY: ghosts[3].targetY
			}
		]
	};
}

export function createEmptyStepEvents(): PacmanStepEvents {
	return {
		ateDots: 0,
		wakaFlip: false,
		atePowerPellet: false,
		ateGhostPts: 0,
		ateFruitPts: 0,
		earnedExtraLife: false,
		died: false,
		levelCleared: false,
		gameOver: false,
		activeSiren: 'none'
	};
}

export interface PacmanSnapshotSource {
	readonly phase: PacmanHudSnapshot['phase'];
	readonly score: number;
	readonly lives: number;
	readonly level: number;
	readonly globalMode: PacmanHudSnapshot['globalMode'];
	readonly frightTimer: number;
	readonly waveTimer: number;
	readonly remainingDots: number;
	readonly totalDots: number;
	readonly dotsEatenRun: number;
	readonly ghostsEatenRun: number;
	readonly fruitsEatenRun: number;
	readonly useGlobalCounter: boolean;
	readonly globalDots: number;
	readonly elroySuspended: boolean;
}

export function writeHudSnapshot(
	out: PacmanHudSnapshot,
	src: PacmanSnapshotSource,
	elroyLevel: 0 | 1 | 2,
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity]
): void {
	out.phase = src.phase;
	out.score = src.score;
	out.lives = src.lives;
	out.level = src.level;
	out.globalMode = src.globalMode;
	out.frightTimer = src.frightTimer;
	out.waveTimer = src.waveTimer;
	out.remainingDots = src.remainingDots;
	out.totalDots = src.totalDots;
	out.dotsEatenRun = src.dotsEatenRun;
	out.ghostsEatenRun = src.ghostsEatenRun;
	out.fruitsEatenRun = src.fruitsEatenRun;
	out.useGlobalCounter = src.useGlobalCounter;
	out.globalDots = src.globalDots;
	out.elroyLevel = elroyLevel;
	out.elroySuspended = src.elroySuspended;
	for (let i = 0; i < 4; i += 1) {
		const g = ghosts[i];
		const row = out.ghosts[i];
		row.state = g.state;
		row.targetX = g.targetX;
		row.targetY = g.targetY;
	}
}

export function resetStepEvents(events: PacmanStepEvents): void {
	events.ateDots = 0;
	events.atePowerPellet = false;
	events.ateGhostPts = 0;
	events.ateFruitPts = 0;
	events.earnedExtraLife = false;
	events.died = false;
	events.levelCleared = false;
	events.gameOver = false;
}

export function computeActiveSiren(
	phase: GamePhase,
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity],
	frightTimer: number,
	remainingDots: number
): SirenTier {
	if (phase !== 'PLAYING') return 'none';
	for (let i = 0; i < 4; i += 1) {
		const s = ghosts[i].state;
		if (s === 'EATEN' || s === 'ENTERING') return 'eyes';
	}
	if (frightTimer > 0) return 'fright';
	return remainingDots <= 60 ? 'tier2' : 'tier1';
}

export function writeEatFreezeInfo(out: FreezeInfoState, hit: GhostEntity, pts: number): void {
	out.active = true;
	out.x = hit.x * PACMAN_TILE;
	out.y = hit.y * PACMAN_TILE;
	out.pts = pts;
	out.ghostId = hit.id;
}
