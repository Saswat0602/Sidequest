import type { RaceDifficulty } from '#lib/games/space-waves/progression/leveling.js';
import type { SwArrowSpriteKey } from '#lib/games/space-waves/renderer/svg-defs.js';

export type ShopCategory = 'arrows' | 'trails' | 'colors';
export type CosmeticSource = 'free' | 'shop' | 'level';
export type DashboardThemeId =
	'deep-space' | 'emerald-hex' | 'slate-teal' | 'lava-core' | 'violet-void';

export type SwTrailStyleId =
	| 'solid'
	| 'dashed'
	| 'double'
	| 'fade'
	| 'neon'
	| 'chain'
	| 'zigzag'
	| 'dots'
	| 'cross'
	| 'plasma'
	| 'tapered'
	| 'prism';

export interface SwArrowItem {
	readonly id: string;
	readonly name: string;
	readonly spriteKey: SwArrowSpriteKey;
	readonly source: CosmeticSource;
	readonly cost: number;
	readonly unlockLevel?: number;
	readonly premium?: boolean;
}

export interface SwTrailItem {
	readonly id: string;
	readonly name: string;
	readonly style: SwTrailStyleId;
	readonly alpha: number;
	readonly source: CosmeticSource;
	readonly cost: number;
	readonly unlockLevel?: number;
	readonly premium?: boolean;
}

export interface SwColorItem {
	readonly id: string;
	readonly name: string;
	readonly hex: number;
	readonly css: string;
	readonly gradientStops?: readonly string[];
	readonly source: CosmeticSource;
	readonly cost: number;
	readonly unlockLevel?: number;
	readonly premium?: boolean;
}

export interface SpaceWavesOwnedSkins {
	readonly arrows: readonly string[];
	readonly trails: readonly string[];
	readonly colors: readonly string[];
}

export interface SpaceWavesEquipped {
	readonly arrow: string;
	readonly trail: string;
	readonly color: string;
}

export interface SpaceWavesSettings {
	readonly musicVol: number;
	readonly sfxVol: number;
	readonly reducedFlash: boolean;
	readonly screenShake: boolean;
	readonly themeId: DashboardThemeId;
}

export interface SpaceWavesSaveData {
	readonly schemaVersion: 2;
	readonly diamonds: number;
	readonly xp: number;
	readonly playerLevel: number;
	readonly raceDifficulty: RaceDifficulty;
	readonly classicBestPct: Readonly<Record<string, number>>;
	readonly classicCleanClear: Readonly<Record<string, boolean>>;
	readonly claimedDiamonds: Readonly<Record<string, boolean>>;
	readonly endlessBestMeters: number;
	readonly raceWins: number;
	readonly unlockedWorlds: readonly string[];
	readonly ownedSkins: SpaceWavesOwnedSkins;
	readonly equipped: SpaceWavesEquipped;
	readonly lastDailySpinUtcDay: string | null;
	readonly settings: SpaceWavesSettings;
}

export interface DailySpinResult {
	readonly awarded: number;
	readonly utcDay: string;
	readonly state: SpaceWavesSaveData;
}
