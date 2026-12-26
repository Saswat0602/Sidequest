import { ACTIVE_POWERUP_ORDER, POWERUPS } from '#lib/games/nebula-dash/game/catalog.js';
import { computePowerupScaling } from '#lib/games/nebula-dash/game/armory-catalog.js';
import { FLEET_SHIPS } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import { computeAccuracyPct, evaluateNebulaRankGrade } from '#lib/games/nebula-dash/game/rules.js';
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
	readonly shotsFired?: number;
	readonly shotsHit?: number;
	readonly hullHits?: number;
}

export type MutableNebulaRunSummary = {
	-readonly [K in keyof NebulaRunSummary]: NebulaRunSummary[K];
};

export function createSummaryScratch(): MutableNebulaRunSummary {
	return {
		difficulty: 'ace',
		startShip: 'valkyrie',
		activeShip: 'valkyrie',
		autoFire: true,
		score: 0,
		scrap: 0,
		kills: 0,
		elitesDestroyed: 0,
		bossesDefeated: 0,
		grazeCount: 0,
		combo: 1,
		maxCombo: 1,
		comboTimer: 0,
		comboMaxTimer: 3.8,
		sectorNum: 1,
		sectorName: '',
		nextSectorName: '',
		nextSectorHasBoss: false,
		sectorAccent: '#68c3c9',
		waveNum: 1,
		waveTotal: 1,
		waveProgress: 0,
		elapsedMs: 0,
		endlessMode: false,
		dailyMode: false,
		bossRush: false,
		victory: false,
		hull: 0,
		maxHull: 1,
		shield: 0,
		maxShield: 1,
		empCharge: 0,
		dashCooldown: 0,
		dashCooldownMax: 1,
		swapCooldown: 0,
		bossActive: false,
		bossName: '',
		bossPhase: 1,
		bossMaxPhases: 1,
		bossHp: 0,
		bossMaxHp: 1,
		bossTurretsAlive: 0,
		bossTurretsTotal: 0,
		bannerKicker: '',
		bannerTitle: '',
		bannerDanger: false,
		bannerRemaining: 0,
		activePowerups: [],
		hangarDraftChoices: [],
		selectedDraftModule: null
	};
}

export function buildNebulaRunSummary(
	src: SummarySource,
	out?: MutableNebulaRunSummary,
	powerupScratch?: { id: ActivePowerupId; remaining: number; duration: number }[]
): NebulaRunSummary {
	const activePowerups = powerupScratch ?? [];
	activePowerups.length = 0;
	for (let i = 0; i < ACTIVE_POWERUP_ORDER.length; i += 1) {
		const id = ACTIVE_POWERUP_ORDER[i];
		const rem = src.player.powerups[id];
		if (rem > 0) activePowerups.push({ id, remaining: rem, duration: POWERUPS[id].duration });
	}
	const b = src.bossSlot;
	const turretsAlive =
		b && b.turretCount > 0 ? (b.turret0.hp > 0 ? 1 : 0) + (b.turret1.hp > 0 ? 1 : 0) : 0;
	const target = out ?? createSummaryScratch();
	target.difficulty = src.difficulty;
	target.startShip = src.startShip;
	target.activeShip = src.player.shipId;
	target.autoFire = src.autoFire;
	target.score = Math.floor(src.score);
	target.scrap = Math.floor(src.scrap);
	target.kills = src.kills;
	target.elitesDestroyed = src.elitesDestroyed;
	target.bossesDefeated = src.bossesDefeated;
	target.grazeCount = src.grazeCount;
	target.combo = src.combo;
	target.maxCombo = src.maxCombo;
	target.comboTimer = src.comboTimer;
	target.comboMaxTimer = 3.2;
	target.sectorNum = src.currentSector.num;
	target.sectorName = src.currentSector.name;
	target.nextSectorName = src.nextSectorName;
	target.nextSectorHasBoss = src.nextSectorHasBoss;
	target.sectorAccent = src.currentSector.accent;
	target.waveNum = Math.min(src.waveIndex + 1, src.currentSector.waves.length);
	target.waveTotal = src.currentSector.waves.length;
	target.waveProgress = src.waveProgress;
	target.elapsedMs = Math.round(src.elapsedMs);
	target.endlessMode = src.endlessMode;
	target.dailyMode = src.dailyMode;
	target.bossRush = src.bossRush;
	target.victory = src.victory;
	target.hull = Math.ceil(src.player.hull);
	target.maxHull = src.player.maxHull;
	target.shield = Math.ceil(src.player.shield);
	target.maxShield = src.player.maxShield;
	target.empCharge = Math.floor(src.player.empCharge);
	target.dashCooldown = src.player.dashCooldown;
	target.dashCooldownMax = src.stats.dashCooldownMax;
	target.swapCooldown = src.player.swapCooldown;
	target.bossActive = Boolean(b && b.active && !b.pendingKill);
	target.bossName = b?.name ?? '';
	target.bossPhase = b?.phaseNum ?? 1;
	target.bossMaxPhases = b?.maxPhases ?? 1;
	target.bossHp = b ? Math.ceil(b.hp) : 0;
	target.bossMaxHp = b ? b.maxHp : 1;
	target.bossTurretsAlive = turretsAlive;
	target.bossTurretsTotal = b?.turretCount ?? 0;
	target.bannerKicker = src.bannerRemaining > 0 ? src.bannerKicker : '';
	target.bannerTitle = src.bannerRemaining > 0 ? src.bannerTitle : '';
	target.bannerDanger = src.bannerDanger;
	target.bannerRemaining = src.bannerRemaining;
	target.activePowerups = activePowerups;
	target.hangarDraftChoices = src.hangarDraftChoices;
	target.selectedDraftModule = src.selectedDraftModule;
	if (src.economy) {
		target.activeFleetShip = src.economy.activeFleetShip;
		target.equippedLoadout = src.economy.loadout;
		target.pilotLevel = src.economy.pilotLevel;
		target.powerupTier = computePowerupScaling(src.economy.pilotLevel).tier;
		target.weaponPowerLevel = src.economy.weaponPowerLevel;
		target.nukeBombs = src.economy.nukeBombs;
		target.ultimateCooldown = src.economy.ultimateCooldown;
		target.ultimateCooldownMax = src.economy.ultimateCooldownMax;
		target.ultimateName = FLEET_SHIPS[src.economy.activeFleetShip].ultimateName;
		target.starCrystalsCollected = src.economy.starCrystalsCollected;
		target.bankedCrystals = src.economy.bankedCrystals;
		target.unbankedCrystals = src.economy.unbankedCrystals;
		target.lootMagnetTimer = src.economy.lootMagnetTimer;
	}
	const fired = src.shotsFired ?? 0;
	const hit = src.shotsHit ?? 0;
	const hullHits = src.hullHits ?? 0;
	const accPct = computeAccuracyPct(fired, hit);
	target.shotsFired = fired;
	target.shotsHit = hit;
	target.accuracyPct = accPct;
	target.hullHits = hullHits;
	target.rankGrade = evaluateNebulaRankGrade(accPct, src.maxCombo, hullHits);
	return target;
}
