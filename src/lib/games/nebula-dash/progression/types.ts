import type { DifficultyId, NebulaMedal, ShipClassId } from '#lib/games/nebula-dash/game/types.js';

export interface NebulaDifficultyRecord {
	readonly bestScore: number;
	readonly bestSector: number;
	readonly bestKills: number;
	readonly victories: number;
	readonly medal: NebulaMedal;
	readonly runs: number;
}

export interface NebulaSaveData {
	readonly schemaVersion: number;
	readonly selectedShipId: ShipClassId;
	readonly selectedDifficulty: DifficultyId;
	readonly autoFire: boolean;
	readonly muted: boolean;
	readonly records: Readonly<Record<DifficultyId, NebulaDifficultyRecord>>;
	readonly bossRushBestScore?: number;
	readonly bossRushVictories?: number;
}

export interface NebulaRunReport {
	readonly difficulty: DifficultyId;
	readonly startShip: ShipClassId;
	readonly score: number;
	readonly sectorReached: number;
	readonly kills: number;
	readonly elitesDestroyed: number;
	readonly bossesDefeated: number;
	readonly maxCombo: number;
	readonly durationMs: number;
	readonly victory: boolean;
	readonly bossRush?: boolean;
}
