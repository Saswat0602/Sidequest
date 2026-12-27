import type { SwArrowSpriteKey } from '#lib/games/space-waves/renderer/svg-defs.js';

export type ShopCategory = 'arrows' | 'trails' | 'colors';

export interface SwArrowItem {
	readonly id: string;
	readonly name: string;
	readonly spriteKey: SwArrowSpriteKey;
	readonly cost: number;
}

export interface SwTrailItem {
	readonly id: string;
	readonly name: string;
	readonly alpha: number;
	readonly cost: number;
}

export interface SwColorItem {
	readonly id: string;
	readonly name: string;
	readonly hex: number;
	readonly css: string;
	readonly cost: number;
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
}

export interface SpaceWavesSaveData {
	readonly schemaVersion: 1;
	readonly diamonds: number;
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
