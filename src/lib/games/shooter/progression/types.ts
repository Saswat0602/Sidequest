import type {
	ShooterArenaId,
	ShooterFireMode,
	ShooterMedal,
	ShooterRank,
	ShooterUpgradeId,
	WeaponId
} from '#lib/games/shooter/game/types.js';
import type { WalletState } from '#lib/platform/progression/economy.js';

export interface ShooterArenaRecord {
	readonly bestScore: number;
	readonly bestWave: number;
	readonly bestKills: number;
	readonly medal: ShooterMedal;
	readonly bestRank: ShooterRank;
	readonly runs: number;
}

export interface ShooterSaveData {
	readonly schemaVersion: number;
	readonly selectedArenaId: ShooterArenaId;
	readonly selectedWeaponId: WeaponId;
	readonly fireMode: ShooterFireMode;
	readonly muted: boolean;
	readonly records: Readonly<Record<ShooterArenaId, ShooterArenaRecord>>;
	readonly wallet?: WalletState;
	readonly unlockedWeapons?: readonly WeaponId[];
	readonly loadout?: readonly WeaponId[];
	readonly upgrades?: Readonly<Record<ShooterUpgradeId, number>>;
	readonly recentPurchaseIds?: readonly string[];
}

export interface ShooterRunReport {
	readonly arenaId: ShooterArenaId;
	readonly score: number;
	readonly wave: number;
	readonly wavesCleared: number;
	readonly kills: number;
	readonly critKills: number;
	readonly barrelKills: number;
	readonly shotsFired: number;
	readonly shotsHit: number;
	readonly durationMs: number;
	readonly peakCombo?: number;
}
