import {
	activatePowerup,
	spawnBurst,
	spawnFloatingText
} from '#lib/games/nebula-dash/game/abilities.js';
import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import { stepEnemyBulletsAndBeams, stepPlayerBullets } from '#lib/games/nebula-dash/game/combat.js';
import {
	clearSpawnTelegraphs,
	createSpawnTelegraphPool,
	type SpawnTelegraph
} from '#lib/games/nebula-dash/game/engine-spawn.js';
import {
	applyPermHullShieldBonuses,
	applyRunEconomyStats,
	applyStartingOrdnance,
	bankSectorCrystals,
	collectStarCrystal,
	createDefaultRunEconomyState,
	fleetShipToLegacyClass,
	grantBonusBomb,
	resetRunEconomy,
	stepRunInputsAndEconomy,
	type RunEconomyConfig
} from '#lib/games/nebula-dash/game/engine-progression.js';
import { FLEET_SHIPS } from '#lib/games/nebula-dash/game/fleet-catalog.js';
import {
	buildSimSummary,
	getFinalSectorCount,
	stepSimEncounter,
	sweepSimKills,
	type EncounterCallbacks,
	type WaveStepHost
} from '#lib/games/nebula-dash/game/engine-waves.js';
import {
	createSummaryScratch,
	type MutableNebulaRunSummary
} from '#lib/games/nebula-dash/game/summary.js';
import { markEnemyDamaged } from '#lib/games/nebula-dash/game/combat.js';
import {
	createEmptyFrameEvents,
	resetFrameEvents,
	type NebulaFrameEvents,
	type NebulaRunSummary
} from '#lib/games/nebula-dash/game/events.js';
import {
	applyDraftedModule,
	purchaseShopUpgrade,
	rollHangarDraftChoices
} from '#lib/games/nebula-dash/game/hangar.js';
import {
	createDropPacer,
	stepPickupsAndFx,
	type DropPacerState
} from '#lib/games/nebula-dash/game/pickups-fx.js';
import {
	computePlayerStats,
	createFreshPlayer,
	createStatsScratch,
	stepPlayerKinematics
} from '#lib/games/nebula-dash/game/player.js';
import { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	applyPlayerDamage,
	collectRemainingScrapPickups,
	createSweepScratch,
	type SweepMetrics
} from '#lib/games/nebula-dash/game/resolution.js';
import {
	BOSS_RUSH_SECTORS,
	buildBossRushSector,
	buildSectorSpec
} from '#lib/games/nebula-dash/game/sectors.js';
import {
	createMulberry32,
	type ActivePowerupId,
	type DifficultyId,
	type EnemySlot,
	type ModuleId,
	type NebulaInputFrame,
	type NebulaPhase,
	type PlayerState,
	type PowerupId,
	type SectorSpec,
	type ShipClassId,
	type ShopUpgradeId
} from '#lib/games/nebula-dash/game/types.js';
import { buildScriptedWaveQueue } from '#lib/games/nebula-dash/game/stage-scripts.js';
import { buildWaveQueue, type WaveSpawnEntry } from '#lib/games/nebula-dash/game/waves.js';
import { fireAuxiliaryWeapons, firePrimaryWeapons } from '#lib/games/nebula-dash/game/weapons.js';

export class NebulaSimulation {
	readonly pools = new NebulaPools();
	readonly telegraphs: SpawnTelegraph[] = createSpawnTelegraphPool();
	readonly events: NebulaFrameEvents = createEmptyFrameEvents();
	player: PlayerState = createFreshPlayer('valkyrie');
	phase: NebulaPhase = 'menu';
	difficulty: DifficultyId = 'ace';
	startShip: ShipClassId = 'valkyrie';
	autoFire = true;
	dailyMode = false;
	bossRush = false;
	simTime = 0;
	elapsedMs = 0;
	score = 0;
	scrap = 0;
	kills = 0;
	elitesDestroyed = 0;
	bossesDefeated = 0;
	grazeCount = 0;
	combo = 1.0;
	maxCombo = 1.0;
	comboTimer = 0;
	lastComboMilestone = 1;
	sectorIndex = 0;
	sectorHullHits = 0;
	totalHullHits = 0;
	shotsFired = 0;
	shotsHit = 0;
	currentSector: SectorSpec = buildSectorSpec(0);
	waveIndex = 0;
	waveTotalEnemies = 1;
	waveExpected = 0;
	waveSpawned = 0;
	waveResolved = 0;
	waveFallbackTimer = 0;
	spawnQueue: WaveSpawnEntry[] = [];
	spawnTimer = 0;
	waveClearDelay = 0;
	warpTimer = 0;
	bossSpawned = false;
	bossWarningIssued = false;
	bossSlot: EnemySlot | null = null;
	endlessMode = false;
	victory = false;
	bannerKicker = '';
	bannerTitle = '';
	bannerDanger = false;
	bannerRemaining = 0;
	hangarDraftChoices: ModuleId[] = [];
	selectedDraftModule: ModuleId | null = null;
	readonly economy = createDefaultRunEconomyState();

	private rng: () => number = createMulberry32(0x5e71ab);
	private nextEnemyUid = 1;
	private grazePopupCooldown = 0;
	private parryPopupCooldown = 0;
	private bossFinaleTimer = 0;
	private bossFinaleTick = 0;
	private bossFinaleX = 380;
	private bossFinaleY = 175;
	private bossFinaleColor = '#d49a4c';
	private readonly stats = createStatsScratch();
	private readonly sweepScratch: SweepMetrics = createSweepScratch();
	private readonly dropPacer: DropPacerState = createDropPacer();
	private readonly summaryScratch: MutableNebulaRunSummary = createSummaryScratch();
	private readonly powerupScratch: { id: ActivePowerupId; remaining: number; duration: number }[] =
		[];
	private readonly noopFn = (): void => {};
	private readonly boundRng = (): number => this.rng();
	private readonly boundDamagePlayer = (dmg: number): void => this.damagePlayer(dmg);
	private readonly boundGraze = (): void => this.onGraze();
	private readonly boundParry = (): void => this.onDashParry();
	private readonly boundPowerup = (id: PowerupId): void =>
		activatePowerup(this.player, id, this.pools, this.rng, this.events);
	private readonly boundScrap = (val: number): void => this.onScrapCollected(val);
	private readonly boundStarCrystal = (): void => {
		if (collectStarCrystal(this.economy, this.player, this.pools, this.rng, this.events)) {
			this.score += Math.round(150 * this.combo);
			this.comboTimer = 3.2;
		}
	};
	private readonly boundBonusPickup = (
		kind: 'weapon' | 'nuke' | 'magnet' | 'spread' | 'missile'
	): void => {
		this.events.powerupPicked = 'overdrive';
		if (kind === 'weapon') {
			this.economy.weaponPowerLevel = Math.min(5, this.economy.weaponPowerLevel + 1);
			spawnFloatingText(
				this.pools,
				this.player.x,
				this.player.y - 28,
				`WEAPON L${this.economy.weaponPowerLevel}`,
				'#d66970'
			);
		} else if (kind === 'nuke') {
			grantBonusBomb(this.economy);
			spawnFloatingText(this.pools, this.player.x, this.player.y - 28, '+1 NUKE', '#d4ab4e');
		} else if (kind === 'spread') {
			this.player.modules.multishot = Math.min(4, this.player.modules.multishot + 1);
			spawnFloatingText(this.pools, this.player.x, this.player.y - 28, 'SPREAD +1', '#dfb062');
		} else if (kind === 'missile') {
			this.player.modules.homing = Math.min(4, this.player.modules.homing + 1);
			spawnFloatingText(this.pools, this.player.x, this.player.y - 28, 'MISSILES +1', '#68c3c9');
		} else {
			this.economy.lootMagnetTimer = 10;
			spawnFloatingText(this.pools, this.player.x, this.player.y - 28, 'MAGNET 10S', '#68c3c9');
		}
	};
	private readonly boundHurtEnemy = (e: EnemySlot, dmg: number, color: string): void =>
		markEnemyDamaged(e, dmg, color, this.pools, this.rng, this.events);
	private readonly encounterCallbacks: EncounterCallbacks = {
		rng: this.boundRng,
		allocUid: (): number => this.nextEnemyUid++,
		onBanner: (k, t, d, dur) => this.setBanner(k, t, d, dur),
		onDamagePlayer: this.boundDamagePlayer,
		onQueueWave: (idx, ann) => this.queueWave(idx, ann),
		onSectorCleared: (isFinal) => {
			this.collectRemainingScrap();
			const diffMult =
				this.difficulty === 'nightmare' ? 1.9 : this.difficulty === 'ace' ? 1.4 : 1.0;
			const sectorNum = this.currentSector.num;
			this.score += Math.round(500 * sectorNum * diffMult);
			if (this.sectorHullHits === 0) {
				this.score += Math.round(1_200 * sectorNum * diffMult);
				spawnFloatingText(
					this.pools,
					this.player.x,
					this.player.y - 42,
					'UNTOUCHED BONUS',
					'#62b38a',
					1.1
				);
			}
			bankSectorCrystals(this.economy);
			if (!isFinal) this.openHangar();
		},
		onCampaignVictory: () => {
			this.victory = true;
			this.phase = 'victory';
			this.events.victory = true;
		}
	};
	private readonly waveHostScratch: WaveStepHost = {
		pools: this.pools,
		telegraphs: this.telegraphs,
		events: this.events,
		player: this.player,
		difficulty: this.difficulty,
		currentSector: this.currentSector,
		sectorIndex: this.sectorIndex,
		waveIndex: this.waveIndex,
		spawnQueue: this.spawnQueue,
		spawnTimer: this.spawnTimer,
		waveClearDelay: this.waveClearDelay,
		waveExpected: this.waveExpected,
		waveSpawned: this.waveSpawned,
		waveResolved: this.waveResolved,
		waveFallbackTimer: this.waveFallbackTimer,
		bossSpawned: this.bossSpawned,
		bossWarningIssued: this.bossWarningIssued,
		bossSlot: this.bossSlot,
		bossRush: this.bossRush,
		endlessMode: this.endlessMode,
		finalSectorCount: getFinalSectorCount(this.bossRush),
		rng: this.encounterCallbacks.rng,
		allocUid: this.encounterCallbacks.allocUid,
		onBanner: this.encounterCallbacks.onBanner,
		onDamagePlayer: this.encounterCallbacks.onDamagePlayer,
		onQueueWave: this.encounterCallbacks.onQueueWave,
		onSectorCleared: this.encounterCallbacks.onSectorCleared,
		onCampaignVictory: this.encounterCallbacks.onCampaignVictory
	};

	getPhase(): NebulaPhase {
		return this.phase;
	}

	getSectorProgress(): number {
		if (this.bossSlot || this.currentSector.waves.length === 0) return 1;
		return Math.min(1, Math.max(0.05, this.waveResolved / Math.max(1, this.waveExpected)));
	}

	startRun(
		difficulty: DifficultyId,
		shipId: ShipClassId,
		seed = 1337,
		dailyMode = false,
		bossRush = false,
		economyConfig?: RunEconomyConfig
	): void {
		this.rng = createMulberry32(seed);
		this.nextEnemyUid = 1;
		this.pools.clearAll();
		clearSpawnTelegraphs(this.telegraphs);
		resetFrameEvents(this.events);
		this.difficulty = difficulty;
		this.dailyMode = bossRush ? false : dailyMode;
		this.bossRush = bossRush;
		const effectiveShip: ShipClassId = this.dailyMode ? 'valkyrie' : shipId;
		this.startShip = effectiveShip;
		this.player = createFreshPlayer(effectiveShip);
		resetRunEconomy(this.economy, this.dailyMode, effectiveShip, economyConfig);
		this.player.shipId = fleetShipToLegacyClass(this.economy.activeFleetShip);
		applyPermHullShieldBonuses(this.player, this.economy);
		applyStartingOrdnance(this.player, economyConfig?.ordnance, this.dailyMode);
		this.simTime = 0;
		this.elapsedMs = 0;
		this.score = 0;
		this.scrap = 0;
		this.kills = 0;
		this.elitesDestroyed = 0;
		this.bossesDefeated = 0;
		this.grazeCount = 0;
		this.shotsFired = 0;
		this.shotsHit = 0;
		this.totalHullHits = 0;
		this.combo = 1.0;
		this.maxCombo = 1.0;
		this.comboTimer = 0;
		this.lastComboMilestone = 1;
		this.endlessMode = false;
		this.victory = false;
		this.waveClearDelay = 0;
		this.bossWarningIssued = false;
		this.hangarDraftChoices = [];
		this.selectedDraftModule = null;
		this.bossFinaleTimer = 0;
		this.bossFinaleTick = 0;
		this.dropPacer.elapsedRunSec = 0;
		this.dropPacer.kills = 0;
		this.dropPacer.sectorIndex = 0;
		this.dropPacer.waveIndex = 0;
		this.dropPacer.powerupCooldown = 0;
		this.phase = 'playing';
		this.beginSector(0);
	}

	returnToMenu(): void {
		this.phase = 'menu';
		this.pools.clearAll();
		clearSpawnTelegraphs(this.telegraphs);
		this.bossSlot = null;
		this.bannerRemaining = 0;
		this.hangarDraftChoices = [];
		this.selectedDraftModule = null;
		resetFrameEvents(this.events);
	}

	setPaused(paused: boolean): void {
		if (paused && (this.phase === 'playing' || this.phase === 'warping')) this.phase = 'paused';
		else if (!paused && this.phase === 'paused') this.phase = 'playing';
	}

	toggleAutoFire(): boolean {
		this.autoFire = !this.autoFire;
		return this.autoFire;
	}

	selectDraftModule(moduleId: ModuleId): void {
		if (this.hangarDraftChoices.includes(moduleId)) this.selectedDraftModule = moduleId;
	}

	buyUpgrade(id: ShopUpgradeId): boolean {
		if (this.phase !== 'hangar') return false;
		const res = purchaseShopUpgrade(this.player, id, this.scrap);
		if (res.purchased) this.scrap = res.remainingScrap;
		return res.purchased;
	}

	launchNextSector(): void {
		if (this.phase !== 'hangar') return;
		applyDraftedModule(this.player, this.selectedDraftModule);
		this.selectedDraftModule = null;
		this.hangarDraftChoices = [];
		this.phase = 'warping';
		this.warpTimer = 0.85;
		this.events.warpJump = true;
		this.beginSector(this.sectorIndex + 1);
	}

	continueEndless(): void {
		if (this.phase !== 'victory' || this.bossRush) return;
		this.endlessMode = true;
		this.openHangar();
	}

	step(input: NebulaInputFrame, dt: number): NebulaFrameEvents {
		resetFrameEvents(this.events);
		this.simTime += dt;
		if (this.bannerRemaining > 0) this.bannerRemaining = Math.max(0, this.bannerRemaining - dt);
		if (this.grazePopupCooldown > 0) {
			this.grazePopupCooldown = Math.max(0, this.grazePopupCooldown - dt);
		}
		if (this.parryPopupCooldown > 0) {
			this.parryPopupCooldown = Math.max(0, this.parryPopupCooldown - dt);
		}
		if (this.bossFinaleTimer > 0) {
			this.stepBossFinale(dt);
		}

		if (this.phase === 'warping') {
			this.warpTimer -= dt;
			stepPickupsAndFx(this.pools, this.player, this.stats, dt, this.noopFn, this.noopFn);
			if (this.warpTimer <= 0) this.phase = 'playing';
			return this.events;
		}
		if (this.phase !== 'playing') return this.events;

		this.elapsedMs += dt * 1000;
		if (this.dropPacer.powerupCooldown > 0) {
			this.dropPacer.powerupCooldown = Math.max(0, this.dropPacer.powerupCooldown - dt);
		}
		this.dropPacer.elapsedRunSec = this.elapsedMs / 1000;
		this.dropPacer.kills = this.kills;
		this.dropPacer.sectorIndex = this.sectorIndex;
		this.dropPacer.waveIndex = this.waveIndex;
		const diff = DIFFICULTIES[this.difficulty];
		computePlayerStats(this.player, diff, this.stats);
		applyRunEconomyStats(this.stats, this.economy, this.player);
		stepRunInputsAndEconomy(this, input, this.stats, dt, this.rng, this.boundHurtEnemy);
		if (this.comboTimer > 0) {
			this.comboTimer -= dt;
			if (this.comboTimer <= 0) {
				this.combo = 1.0;
				this.lastComboMilestone = 1;
			}
		}

		const chronoMult = this.player.powerups.chrono > 0 ? 0.4 : 1.0;
		const finaleSlow = this.bossFinaleTimer > 0 ? 0.45 : 1.0;
		const effDt = dt * chronoMult * finaleSlow;
		stepPlayerKinematics(this.player, input, this.stats, dt, this.rng, this.pools, this.events);
		this.player.fireCooldown -= dt;
		const preBullets = this.pools.countActive(this.pools.playerBullets);
		if ((this.autoFire || input.firing) && this.player.fireCooldown <= 0) {
			this.player.fireCooldown = this.stats.fireInterval;
			firePrimaryWeapons(
				this.player,
				this.stats,
				this.pools,
				this.events,
				this.economy.activeFleetShip
			);
		}
		const activeEnemies = this.pools.countActiveEnemies();
		const autoWingDrones =
			FLEET_SHIPS[this.economy.activeFleetShip].permanentDrones +
			(this.economy.weaponPowerLevel >= 3 ? 2 : 0);
		this.player.bonusDrones = autoWingDrones;
		fireAuxiliaryWeapons(
			this.player,
			this.stats,
			activeEnemies > 0,
			dt,
			this.pools,
			this.events,
			autoWingDrones
		);
		const postBullets = this.pools.countActive(this.pools.playerBullets);
		if (postBullets > preBullets) this.shotsFired += postBullets - preBullets;
		stepPlayerBullets(this.pools, this.player, this.bossSlot, dt, this.rng, this.events);
		this.shotsHit += this.events.shotsHit;
		stepEnemyBulletsAndBeams(
			this.pools,
			this.player,
			this.bossSlot,
			this.stats,
			dt,
			chronoMult,
			this.rng,
			this.events,
			this.boundDamagePlayer,
			this.boundGraze,
			this.boundParry
		);
		this.stepEncounter(dt, effDt, activeEnemies);
		this.sweepKilledEnemies();
		stepPickupsAndFx(
			this.pools,
			this.player,
			this.stats,
			dt,
			this.boundPowerup,
			this.boundScrap,
			this.boundStarCrystal,
			this.boundBonusPickup
		);
		return this.events;
	}

	private beginSector(index: number): void {
		this.sectorIndex = index;
		this.sectorHullHits = 0;
		this.currentSector = this.bossRush ? buildBossRushSector(index) : buildSectorSpec(index);
		this.waveIndex = 0;
		this.waveClearDelay = 0;
		this.bossSpawned = false;
		this.bossWarningIssued = false;
		this.bossSlot = null;
		this.spawnQueue = [];
		this.pools.clearPool(this.pools.beams);
		clearSpawnTelegraphs(this.telegraphs);
		const tag = this.bossRush
			? 'BOSS RUSH'
			: this.dailyMode
				? 'DAILY OP'
				: DIFFICULTIES[this.difficulty].label.toUpperCase();
		this.setBanner(
			this.bossRush
				? `ENCOUNTER ${this.currentSector.num} / ${BOSS_RUSH_SECTORS.length} · ${tag}`
				: `SECTOR ${String(this.currentSector.num).padStart(2, '0')} · ${tag}`,
			this.currentSector.name.toUpperCase(),
			this.bossRush,
			1.9
		);
		if (this.currentSector.waves.length > 0) this.queueWave(0, false);
	}

	private queueWave(waveIdx: number, announce = true): void {
		this.waveIndex = waveIdx;
		const waveDef = this.currentSector.waves[waveIdx];
		if (!waveDef) return;
		const diff = DIFFICULTIES[this.difficulty];
		const scripted =
			!this.bossRush && !this.endlessMode
				? buildScriptedWaveQueue(this.sectorIndex, waveIdx, diff)
				: null;
		this.spawnQueue = scripted ?? buildWaveQueue(waveDef, diff, this.rng);
		this.waveTotalEnemies = Math.max(1, this.spawnQueue.length);
		this.waveExpected = this.spawnQueue.length;
		this.waveSpawned = 0;
		this.waveResolved = 0;
		this.waveFallbackTimer = 0;
		this.spawnTimer = 0.5;
		if (announce) {
			this.setBanner(
				`WAVE ${waveIdx + 1} / ${this.currentSector.waves.length}`,
				`${waveDef.formation.toUpperCase()} FORMATION`,
				false,
				1.35
			);
		}
	}

	private stepEncounter(dt: number, effDt: number, activeCount: number): void {
		stepSimEncounter(this, dt, effDt, activeCount, this.encounterCallbacks, this.waveHostScratch);
	}

	private sweepKilledEnemies(): void {
		const hadBoss = this.bossSlot;
		sweepSimKills(this, this.stats, this.rng, this.sweepScratch, this.dropPacer);
		if (hadBoss && !this.bossSlot) {
			this.bossFinaleX = hadBoss.x;
			this.bossFinaleY = hadBoss.y;
			this.bossFinaleColor = hadBoss.color;
			this.bossFinaleTimer = 1.05;
			this.bossFinaleTick = 0.08;
		}
	}

	private stepBossFinale(dt: number): void {
		this.bossFinaleTimer = Math.max(0, this.bossFinaleTimer - dt);
		this.bossFinaleTick -= dt;
		if (this.bossFinaleTick > 0) return;
		this.bossFinaleTick = 0.14;
		const ox = (this.rng() - 0.5) * 150;
		const oy = (this.rng() - 0.5) * 110;
		spawnBurst(
			this.pools,
			this.rng,
			this.bossFinaleX + ox,
			this.bossFinaleY + oy,
			this.bossFinaleColor,
			16,
			220
		);
		this.events.explosionMedium = true;
		if (this.events.shakeMag < 9) {
			this.events.shakeMag = 9;
			this.events.shakeDuration = Math.max(this.events.shakeDuration, 0.16);
		}
	}

	private damagePlayer(rawAmount: number): void {
		if (this.player.invulnTimer > 0 || this.phase !== 'playing') return;
		const hadShield = this.player.shield > 0;
		const died = applyPlayerDamage(this.player, rawAmount, this.pools, this.rng, this.events);
		if (!hadShield || this.events.playerHullHit) {
			this.sectorHullHits += 1;
			this.totalHullHits += 1;
			this.combo = Math.max(1.0, Math.round((1 + (this.combo - 1) * 0.5) * 100) / 100);
		} else {
			this.combo = Math.max(1.0, Math.round((1 + (this.combo - 1) * 0.8) * 100) / 100);
		}
		this.lastComboMilestone = Math.floor(this.combo / 2) * 2 || 1;
		if (died) {
			this.phase = 'gameover';
		}
	}

	private onGraze(): void {
		this.grazeCount += 1;
		this.combo = Math.min(5.0, Math.round((this.combo + 0.05) * 100) / 100);
		if (this.combo > this.maxCombo) this.maxCombo = this.combo;
		this.comboTimer = Math.max(this.comboTimer, 2.2);
		this.player.empCharge = Math.min(100, this.player.empCharge + 4.0);
		this.score += Math.round(35 * this.combo);
		if (this.grazePopupCooldown <= 0) {
			this.grazePopupCooldown = 0.24;
			spawnFloatingText(this.pools, this.player.x, this.player.y - 34, 'GRAZE!', '#62b38a', 0.85);
		}
	}

	private onDashParry(): void {
		this.combo = Math.min(5.0, Math.round((this.combo + 0.06) * 100) / 100);
		if (this.combo > this.maxCombo) this.maxCombo = this.combo;
		this.comboTimer = Math.max(this.comboTimer, 3.2);
		this.player.empCharge = Math.min(100, this.player.empCharge + 3.0);
		this.score += Math.round(60 * this.combo);
		this.events.hitCrit = true;
		if (this.parryPopupCooldown <= 0) {
			this.parryPopupCooldown = 0.22;
			spawnFloatingText(this.pools, this.player.x, this.player.y - 38, 'PARRY!', '#a8dce0', 0.92);
		}
	}

	private onScrapCollected(value: number): void {
		this.scrap += value;
		this.score += Math.floor(value * 10 * this.combo);
		this.events.scrapPickup = true;
		if (this.player.modules.magnet >= 2) {
			this.player.scrapHealCounter += value;
			if (this.player.scrapHealCounter >= 25) {
				this.player.scrapHealCounter -= 25;
				this.player.hull = Math.min(this.player.maxHull, this.player.hull + 2);
			}
		}
	}

	private collectRemainingScrap(): void {
		const gained = collectRemainingScrapPickups(this.pools);
		this.scrap += gained.scrap;
		this.score += gained.score;
	}

	private openHangar(): void {
		this.phase = 'hangar';
		this.events.sectorClear = true;
		this.pools.clearPool(this.pools.enemyBullets);
		this.pools.clearPool(this.pools.beams);
		clearSpawnTelegraphs(this.telegraphs);
		this.hangarDraftChoices = rollHangarDraftChoices(this.player, this.rng);
		this.selectedDraftModule = this.hangarDraftChoices[0] ?? null;
	}

	private setBanner(kicker: string, title: string, danger: boolean, duration: number): void {
		this.bannerKicker = kicker;
		this.bannerTitle = title;
		this.bannerDanger = danger;
		this.bannerRemaining = duration;
	}

	getDashCooldownMax(): number {
		return this.stats.dashCooldownMax;
	}

	getSummary(): NebulaRunSummary {
		return buildSimSummary(this, this.stats, this.summaryScratch, this.powerupScratch);
	}
}
