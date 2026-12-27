export type GameMode = 'classic' | 'practice' | 'endless' | 'race';
export type DifficultyTier = 'green' | 'yellow' | 'orange' | 'red' | 'purple';
export type SpeedTierKey = 0.5 | 1.0 | 2.0 | 3.0 | 4.0;
export type WaveMode = 'normal' | 'mini';

export type RunState =
	| 'MENU'
	| 'READY'
	| 'PLAYING'
	| 'PAUSED'
	| 'CRASH_FREEZE'
	| 'RESUME_COUNTDOWN'
	| 'RESULT_FAIL'
	| 'RESULT_WIN';

export interface ThemePalette {
	readonly id: string;
	readonly bgTop: number;
	readonly bgBottom: number;
	readonly wallFill: number;
	readonly wallStroke: number;
	readonly hazardFill: number;
	readonly hazardGlow: number;
	readonly accentColor: number;
	readonly parallaxStyle: 'stars' | 'grid' | 'embers' | 'void';
}

export interface WorldDef {
	readonly id: string;
	readonly name: string;
	readonly allowSafeSlide: boolean;
	readonly unlockCostDiamonds: number;
	readonly theme: ThemePalette;
	readonly levelIds: readonly string[];
}

export type ObstacleType =
	| 'block'
	| 'slope45'
	| 'spike'
	| 'miniSpike'
	| 'spikeStrip'
	| 'saw'
	| 'movingSaw'
	| 'orbMine'
	| 'diamond'
	| 'starCoin'
	| 'finishLine';

export interface MotionSpec {
	readonly kind: 'linear' | 'orbit';
	readonly axis?: 'x' | 'y';
	readonly amp?: number;
	readonly orbitRadius?: number;
	readonly freqHz: number;
	readonly phase: number;
}

export interface ObstacleDef {
	readonly id: string;
	readonly type: ObstacleType;
	readonly x: number;
	readonly y: number;
	readonly w?: number;
	readonly h?: number;
	readonly r?: number;
	readonly orientation?: 'up' | 'down' | 'left' | 'right' | 'tl' | 'tr' | 'bl' | 'br';
	readonly slideable?: boolean;
	readonly count?: number;
	readonly motion?: MotionSpec;
}

export interface RacePoint {
	readonly x: number;
	readonly y: number;
}

export interface LevelDef {
	readonly id: string;
	readonly worldId: string;
	readonly index: number;
	readonly name: string;
	readonly difficulty: DifficultyTier;
	readonly speedTier: SpeedTierKey;
	readonly waveMode: WaveMode;
	readonly allowSafeSlide: boolean;
	readonly bpm: number;
	readonly musicTrackId: string;
	readonly lengthBlocks: number;
	readonly spawnY: number;
	readonly themePaletteId?: string;
	readonly obstacles: readonly ObstacleDef[];
	readonly raceCenterline?: readonly RacePoint[];
}

export interface EndlessChunkDef {
	readonly id: string;
	readonly tier: 1 | 2 | 3 | 4;
	readonly widthBlocks: number;
	readonly yEntry: number;
	readonly entryHalfGap: number;
	readonly yExit: number;
	readonly exitHalfGap: number;
	readonly obstacles: readonly ObstacleDef[];
}

export interface PracticeCheckpoint {
	readonly x: number;
	readonly y: number;
	readonly elapsedLevelTime: number;
	readonly isHolding: boolean;
}

export interface HudSnapshot {
	readonly runState: RunState;
	readonly mode: GameMode;
	readonly levelId: string;
	readonly levelName: string;
	readonly progressPct: number;
	readonly meters: number;
	readonly attempt: number;
	readonly practiceFlagsLeft: number;
	readonly practiceCheckpoints: number;
	readonly diamondsSession: number;
	readonly crashPct: number;
	readonly countdownSec: number;
	readonly pbPct?: number;
	readonly racePositions?: readonly number[];
}
