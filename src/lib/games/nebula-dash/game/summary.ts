import { ACTIVE_POWERUP_ORDER, POWERUPS } from '#lib/games/nebula-dash/game/catalog.js';
import { computePowerupScaling } from '#lib/games/nebula-dash/game/armory-catalog.js';
import { FLEET_SHIPS } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import type { RunEconomyState } from '#lib/games/nebula-dash/game/engine-progression.js';
import type { NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type {
	ActivePowerupId,
	ComputedPlayerStats,
	DifficultyId,
	EnemySlot,
	ModuleId,
	PlayerState,
	SectorSpec,
	ShipClassId
} from '#lib/games/nebula-dash/game/types.js';

export interface SummarySource {
	readonly difficulty: DifficultyId;
	readonly startShip: ShipClassId;
	readonly autoFire: boolean;
	readonly score: number;
	readonly scrap: number;
	readonly kills: number;
	readonly elitesDestroyed: number;
	readonly bossesDefeated: number;
	readonly grazeCount: number;
	readonly combo: number;
	readonly maxCombo: number;
	readonly comboTimer: number;
	readonly currentSector: SectorSpec;
	readonly nextSectorName: string;
	readonly nextSectorHasBoss: boolean;
	readonly waveIndex: number;
	readonly waveProgress: number;
	readonly elapsedMs: number;
	readonly endlessMode: boolean;
	readonly dailyMode: boolean;
	readonly bossRush: boolean;
	readonly victory: boolean;
	readonly player: PlayerState;
	readonly stats: ComputedPlayerStats;
	readonly bossSlot: EnemySlot | null;
	readonly bannerKicker: string;
	readonly bannerTitle: string;
	readonly bannerDanger: boolean;
	readonly bannerRemaining: number;
	readonly hangarDraftChoices: readonly ModuleId[];
	readonly selectedDraftModule: ModuleId | null;
	readonly economy?: RunEconomyState;
}

export function buildNebulaRunSummary(src: SummarySource): NebulaRunSummary {
	const activePowerups: { id: ActivePowerupId; remaining: number; duration: number }[] = [];
	for (let i = 0; i < ACTIVE_POWERUP_ORDER.length; i += 1) {
		const id = ACTIVE_POWERUP_ORDER[i];
		const rem = src.player.powerups[id];
		if (rem > 0) activePowerups.push({ id, remaining: rem, duration: POWERUPS[id].duration });
	}
	const b = src.bossSlot;
	const turretsAlive =
		b && b.turretCount > 0 ? (b.turret0.hp > 0 ? 1 : 0) + (b.turret1.hp > 0 ? 1 : 0) : 0;
	return {
		difficulty: src.difficulty,
		startShip: src.startShip,
		activeShip: src.player.shipId,
		autoFire: src.autoFire,
		score: Math.floor(src.score),
		scrap: Math.floor(src.scrap),
		kills: src.kills,
		elitesDestroyed: src.elitesDestroyed,
		bossesDefeated: src.bossesDefeated,
		grazeCount: src.grazeCount,
		combo: src.combo,
		maxCombo: src.maxCombo,
		comboTimer: src.comboTimer,
		comboMaxTimer: 3.8,
		sectorNum: src.currentSector.num,
		sectorName: src.currentSector.name,
		nextSectorName: src.nextSectorName,
		nextSectorHasBoss: src.nextSectorHasBoss,
		sectorAccent: src.currentSector.accent,
		waveNum: Math.min(src.waveIndex + 1, src.currentSector.waves.length),
		waveTotal: src.currentSector.waves.length,
		waveProgress: src.waveProgress,
		elapsedMs: Math.round(src.elapsedMs),
		endlessMode: src.endlessMode,
		dailyMode: src.dailyMode,
		bossRush: src.bossRush,
		victory: src.victory,
		hull: Math.ceil(src.player.hull),
		maxHull: src.player.maxHull,
		shield: Math.ceil(src.player.shield),
		maxShield: src.player.maxShield,
		empCharge: Math.floor(src.player.empCharge),
		dashCooldown: src.player.dashCooldown,
		dashCooldownMax: src.stats.dashCooldownMax,
		swapCooldown: src.player.swapCooldown,
		bossActive: Boolean(b && b.active && !b.pendingKill),
		bossName: b?.name ?? '',
		bossPhase: b?.phaseNum ?? 1,
		bossMaxPhases: b?.maxPhases ?? 1,
		bossHp: b ? Math.ceil(b.hp) : 0,
		bossMaxHp: b ? b.maxHp : 1,
		bossTurretsAlive: turretsAlive,
		bossTurretsTotal: b?.turretCount ?? 0,
		bannerKicker: src.bannerRemaining > 0 ? src.bannerKicker : '',
		bannerTitle: src.bannerRemaining > 0 ? src.bannerTitle : '',
		bannerDanger: src.bannerDanger,
		bannerRemaining: src.bannerRemaining,
		activePowerups,
		hangarDraftChoices: src.hangarDraftChoices,
		selectedDraftModule: src.selectedDraftModule,
		...(src.economy
			? {
					activeFleetShip: src.economy.activeFleetShip,
					equippedLoadout: src.economy.loadout,
					pilotLevel: src.economy.pilotLevel,
					powerupTier: computePowerupScaling(src.economy.pilotLevel).tier,
					weaponPowerLevel: src.economy.weaponPowerLevel,
					nukeBombs: src.economy.nukeBombs,
					ultimateCooldown: src.economy.ultimateCooldown,
					ultimateCooldownMax: src.economy.ultimateCooldownMax,
					ultimateName: FLEET_SHIPS[src.economy.activeFleetShip].ultimateName,
					starCrystalsCollected: src.economy.starCrystalsCollected
				}
			: {})
	};
}
