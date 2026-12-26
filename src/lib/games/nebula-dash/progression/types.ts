import type { FleetShipId, PermUpgradeId } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { DifficultyId, NebulaMedal, ShipClassId } from '#lib/games/nebula-dash/game/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import type { WalletState } from '#lib/platform/progression/economy.js';

export interface NebulaDifficultyRecord {
	readonly bestScore: number;
	readonly bestSector: number;
	readonly bestKills: number;
	readonly victories: number;
	readonly medal: NebulaMedal;
	readonly bestRank?: 'S' | 'A' | 'B' | 'C';
	readonly runs: number;
}

export interface NebulaSaveData {
	readonly schemaVersion: number;
	readonly selectedShipId: ShipClassId;
	readonly selectedDifficulty: DifficultyId;
	readonly autoFire: boolean;
	readonly mouseFollow?: boolean;
	readonly muted: boolean;
	readonly records: Readonly<Record<DifficultyId, NebulaDifficultyRecord>>;
	readonly bossRushBestScore?: number;
	readonly bossRushVictories?: number;
	readonly wallet?: WalletState;
	readonly unlockedShips?: readonly FleetShipId[];
	readonly unlockedSkins?: readonly ShipSkinId[];
	readonly selectedFleetShip?: FleetShipId;
	readonly selectedSkinId?: ShipSkinId;
	readonly selectedOrdnance?: import('#lib/games/nebula-dash/game/ordnance.js').SecondaryOrdnanceId;
	readonly loadout?: readonly FleetShipId[];
	readonly permUpgrades?: Readonly<Record<PermUpgradeId, number>>;
	readonly recentPurchaseIds?: readonly string[];
	readonly grandfatheredLegacy?: boolean;
}

export interface NebulaRunReport {
	readonly difficulty: DifficultyId;
	readonly startShip: ShipClassId;
	readonly fleetShip?: FleetShipId;
	readonly score: number;
	readonly sectorReached: number;
	readonly kills: number;
	readonly elitesDestroyed: number;
	readonly bossesDefeated: number;
	readonly maxCombo: number;
	readonly durationMs: number;
	readonly victory: boolean;
	readonly bossRush?: boolean;
	readonly dailyMode?: boolean;
	readonly starCrystalsCollected?: number;
	readonly bankedCrystals?: number;
	readonly unbankedCrystals?: number;
	readonly rankGrade?: 'S' | 'A' | 'B' | 'C';
}
