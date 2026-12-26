import type {
	ActivePowerupId,
	DifficultyId,
	ModuleId,
	PowerupId,
	ShipClassId
} from '#lib/games/nebula-dash/game/types.js';

export interface NebulaFrameEvents {
	shotShip: ShipClassId | null;
	shotHyper: boolean;
	shotWingman: boolean;
	missileLaunched: boolean;
	missileImpact: boolean;
	arcLightning: boolean;
	cryoShot: boolean;
	shipSwapped: boolean;
	overdriveActivated: boolean;
	phaseDash: boolean;
	phaseShockwave: boolean;
	empNova: boolean;
	empReady: boolean;
	shieldRechargeStart: boolean;
	shieldFull: boolean;
	powerupPicked: PowerupId | null;
	hitArmor: boolean;
	hitShield: boolean;
	hitCrit: boolean;
	shotsHit: number;
	enemyShot: boolean;
	enemySpreadShot: boolean;
	sniperLock: boolean;
	sniperFire: boolean;
	mineDeploy: boolean;
	mineDetonate: boolean;
	explosionSmall: boolean;
	explosionMedium: boolean;
	explosionElite: boolean;
	playerShieldHit: boolean;
	shieldBreak: boolean;
	playerHullHit: boolean;
	lowHullAlarm: boolean;
	bossWarning: boolean;
	bossSpawn: boolean;
	bossPhaseShift: boolean;
	bossTurretDestroy: boolean;
	bossLaserCharge: boolean;
	bossLaserBeam: boolean;
	bossDefeat: boolean;
	scrapPickup: boolean;
	comboMilestone: boolean;
	sectorClear: boolean;
	warpJump: boolean;
	victory: boolean;
	gameOver: boolean;
	shakeMag: number;
	shakeDuration: number;
	flashAlpha: number;
	flashColor: string;
	hitStop: number;
}

export interface NebulaRunSummary {
	readonly difficulty: DifficultyId;
	readonly startShip: ShipClassId;
	readonly activeShip: ShipClassId;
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
	readonly comboMaxTimer: number;
	readonly sectorNum: number;
	readonly sectorName: string;
	readonly nextSectorName: string;
	readonly nextSectorHasBoss: boolean;
	readonly sectorAccent: string;
	readonly waveNum: number;
	readonly waveTotal: number;
	readonly waveProgress: number;
	readonly elapsedMs: number;
	readonly endlessMode: boolean;
	readonly dailyMode: boolean;
	readonly bossRush: boolean;
	readonly victory: boolean;
	readonly hull: number;
	readonly maxHull: number;
	readonly shield: number;
	readonly maxShield: number;
	readonly empCharge: number;
	readonly dashCooldown: number;
	readonly dashCooldownMax: number;
	readonly swapCooldown: number;
	readonly bossActive: boolean;
	readonly bossName: string;
	readonly bossPhase: number;
	readonly bossMaxPhases: number;
	readonly bossHp: number;
	readonly bossMaxHp: number;
	readonly bossTurretsAlive: number;
	readonly bossTurretsTotal: number;
	readonly bannerKicker: string;
	readonly bannerTitle: string;
	readonly bannerDanger: boolean;
	readonly bannerRemaining: number;
	readonly activePowerups: readonly {
		readonly id: ActivePowerupId;
		readonly remaining: number;
		readonly duration: number;
	}[];
	readonly hangarDraftChoices: readonly ModuleId[];
	readonly selectedDraftModule: ModuleId | null;
	readonly activeFleetShip?: import('#lib/games/nebula-dash/game/fleet-catalog.js').FleetShipId;
	readonly equippedLoadout?: readonly import('#lib/games/nebula-dash/game/fleet-catalog.js').FleetShipId[];
	readonly pilotLevel?: number;
	readonly powerupTier?: number;
	readonly weaponPowerLevel?: number;
	readonly nukeBombs?: number;
	readonly ultimateCooldown?: number;
	readonly ultimateCooldownMax?: number;
	readonly ultimateName?: string;
	readonly starCrystalsCollected?: number;
	readonly bankedCrystals?: number;
	readonly unbankedCrystals?: number;
	readonly lootMagnetTimer?: number;
	readonly shotsFired?: number;
	readonly shotsHit?: number;
	readonly accuracyPct?: number;
	readonly hullHits?: number;
	readonly rankGrade?: 'S' | 'A' | 'B' | 'C';
}

export function createEmptyFrameEvents(): NebulaFrameEvents {
	return {
		shotShip: null,
		shotHyper: false,
		shotWingman: false,
		missileLaunched: false,
		missileImpact: false,
		arcLightning: false,
		cryoShot: false,
		shipSwapped: false,
		overdriveActivated: false,
		phaseDash: false,
		phaseShockwave: false,
		empNova: false,
		empReady: false,
		shieldRechargeStart: false,
		shieldFull: false,
		powerupPicked: null,
		hitArmor: false,
		hitShield: false,
		hitCrit: false,
		shotsHit: 0,
		enemyShot: false,
		enemySpreadShot: false,
		sniperLock: false,
		sniperFire: false,
		mineDeploy: false,
		mineDetonate: false,
		explosionSmall: false,
		explosionMedium: false,
		explosionElite: false,
		playerShieldHit: false,
		shieldBreak: false,
		playerHullHit: false,
		lowHullAlarm: false,
		bossWarning: false,
		bossSpawn: false,
		bossPhaseShift: false,
		bossTurretDestroy: false,
		bossLaserCharge: false,
		bossLaserBeam: false,
		bossDefeat: false,
		scrapPickup: false,
		comboMilestone: false,
		sectorClear: false,
		warpJump: false,
		victory: false,
		gameOver: false,
		shakeMag: 0,
		shakeDuration: 0,
		flashAlpha: 0,
		flashColor: '#68c3c9',
		hitStop: 0
	};
}

export function resetFrameEvents(ev: NebulaFrameEvents): void {
	ev.shotShip = null;
	ev.shotHyper = false;
	ev.shotWingman = false;
	ev.missileLaunched = false;
	ev.missileImpact = false;
	ev.arcLightning = false;
	ev.cryoShot = false;
	ev.shipSwapped = false;
	ev.overdriveActivated = false;
	ev.phaseDash = false;
	ev.phaseShockwave = false;
	ev.empNova = false;
	ev.empReady = false;
	ev.shieldRechargeStart = false;
	ev.shieldFull = false;
	ev.powerupPicked = null;
	ev.hitArmor = false;
	ev.hitShield = false;
	ev.hitCrit = false;
	ev.shotsHit = 0;
	ev.enemyShot = false;
	ev.enemySpreadShot = false;
	ev.sniperLock = false;
	ev.sniperFire = false;
	ev.mineDeploy = false;
	ev.mineDetonate = false;
	ev.explosionSmall = false;
	ev.explosionMedium = false;
	ev.explosionElite = false;
	ev.playerShieldHit = false;
	ev.shieldBreak = false;
	ev.playerHullHit = false;
	ev.lowHullAlarm = false;
	ev.bossWarning = false;
	ev.bossSpawn = false;
	ev.bossPhaseShift = false;
	ev.bossTurretDestroy = false;
	ev.bossLaserCharge = false;
	ev.bossLaserBeam = false;
	ev.bossDefeat = false;
	ev.scrapPickup = false;
	ev.comboMilestone = false;
	ev.sectorClear = false;
	ev.warpJump = false;
	ev.victory = false;
	ev.gameOver = false;
	ev.shakeMag = 0;
	ev.shakeDuration = 0;
	ev.flashAlpha = 0;
	ev.flashColor = '#68c3c9';
	ev.hitStop = 0;
}
