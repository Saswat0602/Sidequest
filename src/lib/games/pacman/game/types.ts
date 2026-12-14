export type Direction = 'NONE' | 'UP' | 'LEFT' | 'DOWN' | 'RIGHT';

export type GhostId = 'blinky' | 'pinky' | 'inky' | 'clyde';

export type GhostState = 'HOUSE' | 'EXITING' | 'NORMAL' | 'FRIGHT' | 'EATEN' | 'ENTERING';

export type WaveMode = 'SCATTER' | 'CHASE';

export type GamePhase =
	'MENU' | 'INTRO' | 'READY' | 'PLAYING' | 'PAUSED' | 'DYING' | 'LEVEL_CLEAR' | 'GAME_OVER';

export type SirenTier = 'none' | 'tier1' | 'tier2' | 'fright' | 'eyes';

export type FruitId =
	'cherry' | 'strawberry' | 'orange' | 'apple' | 'melon' | 'galaxian' | 'bell' | 'key';

export type PacmanMedal = 'none' | 'bronze' | 'silver' | 'gold';

export interface FruitSpec {
	readonly id: FruitId;
	readonly pts: number;
	readonly color: string;
}

export interface WaveSegment {
	readonly mode: WaveMode;
	readonly dur: number;
}

export interface SpeedRatios {
	readonly pac: number;
	readonly pacFright: number;
	readonly ghost: number;
	readonly ghostFright: number;
	readonly tunnel: number;
	readonly elroy1: number;
	readonly elroy2: number;
}

export interface PacEntity {
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	dir: Direction;
	nextDir: Direction;
	mouth: number;
	pauseFrames: number;
	moving: boolean;
}

export interface GhostEntity {
	readonly id: GhostId;
	readonly name: string;
	readonly color: string;
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	dir: Direction;
	state: GhostState;
	readonly scatterX: number;
	readonly scatterY: number;
	targetX: number;
	targetY: number;
	dotLimit: number;
	dotCount: number;
	reversePending: boolean;
	lastDecisionCol: number;
	lastDecisionRow: number;
	bobDir: 1 | -1;
}

export interface FruitState {
	active: boolean;
	id: FruitId;
	pts: number;
	color: string;
	timer: number;
}

export interface FruitPopupState {
	active: boolean;
	pts: number;
	timer: number;
}

export interface FreezeInfoState {
	active: boolean;
	x: number;
	y: number;
	pts: number;
	ghostId: GhostId;
}

export interface PacmanStepEvents {
	ateDots: number;
	wakaFlip: boolean;
	atePowerPellet: boolean;
	ateGhostPts: number;
	ateFruitPts: number;
	earnedExtraLife: boolean;
	died: boolean;
	levelCleared: boolean;
	gameOver: boolean;
	activeSiren: SirenTier;
}

export interface GhostTelemetryRow {
	id: GhostId;
	name: string;
	color: string;
	state: GhostState;
	targetX: number;
	targetY: number;
}

export interface PacmanHudSnapshot {
	phase: GamePhase;
	score: number;
	lives: number;
	level: number;
	globalMode: WaveMode;
	frightTimer: number;
	waveTimer: number;
	remainingDots: number;
	totalDots: number;
	dotsEatenRun: number;
	ghostsEatenRun: number;
	fruitsEatenRun: number;
	useGlobalCounter: boolean;
	globalDots: number;
	elroyLevel: 0 | 1 | 2;
	elroySuspended: boolean;
	ghosts: readonly [GhostTelemetryRow, GhostTelemetryRow, GhostTelemetryRow, GhostTelemetryRow];
}
