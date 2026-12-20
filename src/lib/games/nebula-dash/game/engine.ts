import {
	activatePowerup,
	triggerEmpNova,
	triggerPhaseDash
} from '#lib/games/nebula-dash/game/abilities.js';
import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import {
	markEnemyDamaged,
	stepEnemyBulletsAndBeams,
	stepPlayerBullets
} from '#lib/games/nebula-dash/game/combat.js';
import { stepEnemyAI } from '#lib/games/nebula-dash/game/enemies.js';
import {
	clearSpawnTelegraphs,
	countActiveTelegraphs,
	createSpawnTelegraphPool,
	evaluateWaveClear,
	spawnNextFromQueue,
	spawnSectorBoss,
	stepSpawnTelegraphs,
	type SpawnTelegraph
} from '#lib/games/nebula-dash/game/engine-spawn.js';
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
import { stepPickupsAndFx } from '#lib/games/nebula-dash/game/pickups-fx.js';
import {
	computePlayerStats,
	createFreshPlayer,
	createStatsScratch,
	resolveCycleShip,
	stepPlayerKinematics,
	swapPlayerFighter
} from '#lib/games/nebula-dash/game/player.js';
import { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	applyPlayerDamage,
	collectRemainingScrapPickups,
	sweepKilledEnemiesInPools,
	type SweepMetrics
} from '#lib/games/nebula-dash/game/resolution.js';
import { buildSectorSpec, CAMPAIGN_SECTOR_COUNT } from '#lib/games/nebula-dash/game/sectors.js';
import { buildNebulaRunSummary } from '#lib/games/nebula-dash/game/summary.js';
import {
	createMulberry32,
	NEBULA_WORLD_H,
	type DifficultyId,
	type EnemySlot,
	type ModuleId,
	type NebulaInputFrame,
	type NebulaPhase,
	type PlayerState,
	type SectorSpec,
	type ShipClassId,
	type ShopUpgradeId
} from '#lib/games/nebula-dash/game/types.js';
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
	currentSector: SectorSpec = buildSectorSpec(0);
	waveIndex = 0;
	waveTotalEnemies = 1;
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

	private rng: () => number = createMulberry32(0x5e71ab);
	private nextEnemyUid = 1;
	private readonly stats = createStatsScratch();
	private readonly sweepScratch: SweepMetrics = {
		kills: 0,
		elitesDestroyed: 0,
		bossesDefeated: 0,
		score: 0,
		combo: 1,
		maxCombo: 1,
		comboTimer: 0,
		lastComboMilestone: 1,
		bossCleared: false
	};

	getPhase(): NebulaPhase {
		return this.phase;
	}

	getSectorProgress(): number {
		if (this.bossSlot) return 1;
		const pending =
			this.spawnQueue.length +
			countActiveTelegraphs(this.telegraphs) +
			this.pools.countActiveEnemies();
		return Math.min(1, Math.max(0.05, 1 - pending / Math.max(1, this.waveTotalEnemies)));
	}

	startRun(difficulty: DifficultyId, shipId: ShipClassId, seed = 1337, dailyMode = false): void {
		this.rng = createMulberry32(seed);
		this.nextEnemyUid = 1;
		this.pools.clearAll();
		clearSpawnTelegraphs(this.telegraphs);
		resetFrameEvents(this.events);
		this.difficulty = difficulty;
		this.startShip = shipId;
		this.dailyMode = dailyMode;
		this.player = createFreshPlayer(shipId);
		this.simTime = 0;
		this.elapsedMs = 0;
		this.score = 0;
		this.scrap = 0;
		this.kills = 0;
		this.elitesDestroyed = 0;
		this.bossesDefeated = 0;
		this.grazeCount = 0;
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
		this.phase = 'playing';
		this.beginSector(0);
	}

	returnToMenu(): void {
		this.phase = 'menu';
		this.pools.clearAll();
		clearSpawnTelegraphs(this.telegraphs);
		this.bossSlot = null;
		this.bannerRemaining = 0;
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
		if (this.phase !== 'victory') return;
		this.endlessMode = true;
		this.openHangar();
	}

	step(input: NebulaInputFrame, dt: number): NebulaFrameEvents {
		resetFrameEvents(this.events);
		this.simTime += dt;
		if (this.bannerRemaining > 0) this.bannerRemaining = Math.max(0, this.bannerRemaining - dt);

		if (this.phase === 'warping') {
			this.warpTimer -= dt;
			stepPickupsAndFx(
				this.pools,
				this.player,
				this.stats,
				dt,
				() => {},
				() => {}
			);
			if (this.warpTimer <= 0) this.phase = 'playing';
			return this.events;
		}
		if (this.phase !== 'playing') return this.events;

		this.elapsedMs += dt * 1000;
		const diff = DIFFICULTIES[this.difficulty];
		computePlayerStats(this.player, diff, this.stats);

		if (input.autoFireTogglePressed) this.autoFire = !this.autoFire;
		if (input.swapShip) {
			swapPlayerFighter(this.player, input.swapShip, this.pools, this.rng, this.events);
		} else if (input.cycleShipDelta !== 0) {
			swapPlayerFighter(
				this.player,
				resolveCycleShip(this.player.shipId, input.cycleShipDelta),
				this.pools,
				this.rng,
				this.events
			);
		}
		if (input.dashPressed) {
			triggerPhaseDash(
				this.player,
				input,
				this.stats,
				this.pools,
				this.rng,
				this.events,
				(e, d, c) => markEnemyDamaged(e, d, c, this.pools, this.rng, this.events)
			);
		}
		if (input.empPressed) {
			triggerEmpNova(this.player, this.stats, this.pools, this.rng, this.events, (e, d, c) =>
				markEnemyDamaged(e, d, c, this.pools, this.rng, this.events)
			);
		}
		if (this.comboTimer > 0) {
			this.comboTimer -= dt;
			if (this.comboTimer <= 0) {
				this.combo = 1.0;
				this.lastComboMilestone = 1;
			}
		}

		const chronoMult = this.player.powerups.chrono > 0 ? 0.4 : 1.0;
		const effDt = dt * chronoMult;
		stepPlayerKinematics(this.player, input, this.stats, dt, this.rng, this.pools, this.events);
		this.player.fireCooldown -= dt;
		if ((this.autoFire || input.firing) && this.player.fireCooldown <= 0) {
			this.player.fireCooldown = this.stats.fireInterval;
			firePrimaryWeapons(this.player, this.stats, this.pools, this.events);
		}
		const activeEnemies = this.pools.countActiveEnemies();
		fireAuxiliaryWeapons(this.player, this.stats, activeEnemies > 0, dt, this.pools, this.events);
		stepPlayerBullets(this.pools, this.player, this.bossSlot, dt, this.rng, this.events);
		stepEnemyBulletsAndBeams(
			this.pools,
			this.player,
			this.bossSlot,
			this.stats,
			dt,
			chronoMult,
			this.rng,
			this.events,
			(dmg) => this.damagePlayer(dmg),
			() => this.onGraze()
		);
		this.stepWaveAndEnemies(dt, effDt, activeEnemies);
		this.sweepKilledEnemies();
		stepPickupsAndFx(
			this.pools,
			this.player,
			this.stats,
			dt,
			(id) => activatePowerup(this.player, id, this.pools, this.rng, this.events),
			(val) => this.onScrapCollected(val)
		);
		return this.events;
	}

	private beginSector(index: number): void {
		this.sectorIndex = index;
		this.currentSector = buildSectorSpec(index);
		this.waveIndex = 0;
		this.waveClearDelay = 0;
		this.bossSpawned = false;
		this.bossWarningIssued = false;
		this.bossSlot = null;
		this.pools.clearPool(this.pools.beams);
		clearSpawnTelegraphs(this.telegraphs);
		const tag = this.dailyMode ? 'DAILY OP' : DIFFICULTIES[this.difficulty].label.toUpperCase();
		this.setBanner(
			`SECTOR ${String(this.currentSector.num).padStart(2, '0')} · ${tag}`,
			this.currentSector.name.toUpperCase(),
			false,
			1.9
		);
		this.queueWave(0, false);
	}

	private queueWave(waveIdx: number, announce = true): void {
		this.waveIndex = waveIdx;
		const waveDef = this.currentSector.waves[waveIdx];
		this.spawnQueue = buildWaveQueue(waveDef, DIFFICULTIES[this.difficulty], this.rng);
		this.waveTotalEnemies = Math.max(1, this.spawnQueue.length);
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

	private stepWaveAndEnemies(dt: number, effDt: number, activeCount: number): void {
		const diff = DIFFICULTIES[this.difficulty];
		const allocUid = (): number => this.nextEnemyUid++;
		stepSpawnTelegraphs(
			this.telegraphs,
			this.pools,
			effDt,
			this.sectorIndex,
			diff,
			this.rng,
			allocUid
		);

		if (this.spawnQueue.length > 0) {
			this.spawnTimer -= effDt;
			if (this.spawnTimer <= 0) {
				const next = this.spawnQueue.pop();
				const waveDef = this.currentSector.waves[this.waveIndex];
				if (next) {
					spawnNextFromQueue(
						next,
						waveDef.formation,
						this.telegraphs,
						this.pools,
						this.sectorIndex,
						diff,
						this.rng,
						allocUid
					);
				}
				this.spawnTimer = waveDef.interval / Math.sqrt(diff.spawnMult);
			}
		} else if (activeCount === 0 && countActiveTelegraphs(this.telegraphs) === 0) {
			this.advanceClearedWave(dt, diff, allocUid);
		}

		for (let i = 0; i < this.pools.enemies.length; i += 1) {
			const e = this.pools.enemies[i];
			if (!e.active || e.pendingKill) continue;
			stepEnemyAI(
				e,
				this.player,
				diff,
				dt,
				effDt,
				this.pools,
				this.rng,
				this.events,
				allocUid,
				this.sectorIndex,
				activeCount,
				(name, phase) => this.setBanner(name.toUpperCase(), `PHASE ${phase} OVERDRIVE`, true, 1.7)
			);
			if (!e.isBoss && e.y > NEBULA_WORLD_H + 72) {
				e.active = false;
				continue;
			}
			const hitR = e.radius + this.player.radius * 0.78;
			const dx = e.x - this.player.x;
			const dy = e.y - this.player.y;
			if (dx * dx + dy * dy <= hitR * hitR) {
				this.damagePlayer(e.isBoss ? 30 : 22);
				if (!e.isBoss) markEnemyDamaged(e, 50, '#d66970', this.pools, this.rng, this.events);
			}
		}
	}

	private advanceClearedWave(
		dt: number,
		diff: (typeof DIFFICULTIES)[DifficultyId],
		allocUid: () => number
	): void {
		const dec = evaluateWaveClear(
			this.waveClearDelay,
			dt,
			this.waveIndex,
			this.currentSector.waves.length,
			this.currentSector.boss !== null,
			this.bossSpawned,
			this.bossWarningIssued
		);
		this.waveClearDelay = dec.nextDelay;
		if (dec.action === 'next-wave') {
			this.queueWave(this.waveIndex + 1, true);
		} else if (dec.action === 'boss-warning' && this.currentSector.boss) {
			this.bossWarningIssued = true;
			this.events.bossWarning = true;
			this.setBanner(
				'WARNING · HOSTILE DREADNOUGHT',
				this.currentSector.boss.name.toUpperCase(),
				true,
				1.8
			);
		} else if (dec.action === 'spawn-boss') {
			this.bossSpawned = true;
			this.bossSlot = spawnSectorBoss(
				this.pools,
				this.currentSector,
				this.sectorIndex,
				diff,
				this.events,
				allocUid
			);
		} else if (dec.action === 'sector-done') {
			this.collectRemainingScrap();
			if (this.sectorIndex === CAMPAIGN_SECTOR_COUNT - 1 && !this.endlessMode) {
				this.victory = true;
				this.phase = 'victory';
				this.events.victory = true;
			} else {
				this.openHangar();
			}
		}
	}

	private sweepKilledEnemies(): void {
		const s = this.sweepScratch;
		s.kills = this.kills;
		s.elitesDestroyed = this.elitesDestroyed;
		s.bossesDefeated = this.bossesDefeated;
		s.score = this.score;
		s.combo = this.combo;
		s.maxCombo = this.maxCombo;
		s.comboTimer = this.comboTimer;
		s.lastComboMilestone = this.lastComboMilestone;
		sweepKilledEnemiesInPools(this.pools, this.player, this.stats, this.rng, this.events, s);
		this.kills = s.kills;
		this.elitesDestroyed = s.elitesDestroyed;
		this.bossesDefeated = s.bossesDefeated;
		this.score = s.score;
		this.combo = s.combo;
		this.maxCombo = s.maxCombo;
		this.comboTimer = s.comboTimer;
		this.lastComboMilestone = s.lastComboMilestone;
		if (s.bossCleared) this.bossSlot = null;
	}

	private damagePlayer(rawAmount: number): void {
		if (this.player.invulnTimer > 0 || this.phase !== 'playing') return;
		this.combo = 1.0;
		this.lastComboMilestone = 1;
		if (applyPlayerDamage(this.player, rawAmount, this.pools, this.rng, this.events)) {
			this.phase = 'gameover';
		}
	}

	private onGraze(): void {
		this.grazeCount += 1;
		this.comboTimer = Math.max(this.comboTimer, 2.2);
		this.score += Math.round(25 * this.combo);
	}

	private onScrapCollected(value: number): void {
		this.scrap += value;
		this.score += Math.floor(value * 5 * this.combo);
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
		const gained = collectRemainingScrapPickups(this.pools, this.combo);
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

	getSummary(): NebulaRunSummary {
		const nextSector = buildSectorSpec(this.sectorIndex + 1);
		return buildNebulaRunSummary({
			difficulty: this.difficulty,
			startShip: this.startShip,
			autoFire: this.autoFire,
			score: this.score,
			scrap: this.scrap,
			kills: this.kills,
			elitesDestroyed: this.elitesDestroyed,
			bossesDefeated: this.bossesDefeated,
			grazeCount: this.grazeCount,
			combo: this.combo,
			maxCombo: this.maxCombo,
			comboTimer: this.comboTimer,
			currentSector: this.currentSector,
			nextSectorName: nextSector.name,
			nextSectorHasBoss: nextSector.boss !== null,
			waveIndex: this.waveIndex,
			waveProgress: this.getSectorProgress(),
			elapsedMs: this.elapsedMs,
			endlessMode: this.endlessMode,
			dailyMode: this.dailyMode,
			victory: this.victory,
			player: this.player,
			stats: this.stats,
			bossSlot: this.bossSlot,
			bannerKicker: this.bannerKicker,
			bannerTitle: this.bannerTitle,
			bannerDanger: this.bannerDanger,
			bannerRemaining: this.bannerRemaining,
			hangarDraftChoices: this.hangarDraftChoices,
			selectedDraftModule: this.selectedDraftModule
		});
	}
}
