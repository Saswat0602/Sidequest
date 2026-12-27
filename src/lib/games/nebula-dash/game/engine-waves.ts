import { DIFFICULTIES } from '#lib/games/nebula-dash/game/catalog.js';
import { markEnemyDamaged } from '#lib/games/nebula-dash/game/combat.js';
import { stepEnemyAI } from '#lib/games/nebula-dash/game/enemies.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import {
	countActiveTelegraphs,
	evaluateWaveClear,
	spawnNextFromQueue,
	spawnSectorBoss,
	stepSpawnTelegraphs,
	type SpawnTelegraph
} from '#lib/games/nebula-dash/game/engine-spawn.js';
import type { NebulaFrameEvents, NebulaRunSummary } from '#lib/games/nebula-dash/game/events.js';
import type { DropPacerState } from '#lib/games/nebula-dash/game/pickups-fx.js';
import type { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	sweepKilledEnemiesInPools,
	type SweepMetrics
} from '#lib/games/nebula-dash/game/resolution.js';
import {
	BOSS_RUSH_SECTORS,
	buildBossRushSector,
	buildSectorSpec,
	CAMPAIGN_SECTOR_COUNT
} from '#lib/games/nebula-dash/game/sectors.js';
import {
	buildNebulaRunSummary,
	type MutableNebulaRunSummary
} from '#lib/games/nebula-dash/game/summary.js';
import {
	NEBULA_WORLD_H,
	type ComputedPlayerStats,
	type DifficultyId,
	type EnemySlot,
	type PlayerState,
	type SectorSpec
} from '#lib/games/nebula-dash/game/types.js';
import type { WaveSpawnEntry } from '#lib/games/nebula-dash/game/waves.js';

export interface WaveStepHost {
	pools: NebulaPools;
	telegraphs: SpawnTelegraph[];
	events: NebulaFrameEvents;
	player: PlayerState;
	difficulty: DifficultyId;
	currentSector: SectorSpec;
	sectorIndex: number;
	waveIndex: number;
	spawnQueue: WaveSpawnEntry[];
	spawnTimer: number;
	waveClearDelay: number;
	waveExpected: number;
	waveSpawned: number;
	waveResolved: number;
	waveFallbackTimer: number;
	bossSpawned: boolean;
	bossWarningIssued: boolean;
	bossSlot: EnemySlot | null;
	bossRush: boolean;
	endlessMode: boolean;
	finalSectorCount: number;
	rng: () => number;
	allocUid: () => number;
	onBanner: (kicker: string, title: string, danger: boolean, duration: number) => void;
	onDamagePlayer: (amount: number) => void;
	onQueueWave: (waveIdx: number, announce: boolean) => void;
	onSectorCleared: (isFinalVictory: boolean) => void;
	onCampaignVictory: () => void;
}

export function buildSimSummary(
	sim: NebulaSimulation,
	stats: ComputedPlayerStats,
	out?: MutableNebulaRunSummary,
	powerupScratch?: {
		id: import('#lib/games/nebula-dash/game/types.js').ActivePowerupId;
		remaining: number;
		duration: number;
	}[]
): NebulaRunSummary {
	const nextSector = sim.bossRush
		? buildBossRushSector(sim.sectorIndex + 1)
		: buildSectorSpec(sim.sectorIndex + 1);
	return buildNebulaRunSummary(
		{
			difficulty: sim.difficulty,
			startShip: sim.startShip,
			autoFire: sim.autoFire,
			score: sim.score,
			scrap: sim.scrap,
			kills: sim.kills,
			elitesDestroyed: sim.elitesDestroyed,
			bossesDefeated: sim.bossesDefeated,
			grazeCount: sim.grazeCount,
			combo: sim.combo,
			maxCombo: sim.maxCombo,
			comboTimer: sim.comboTimer,
			currentSector: sim.currentSector,
			nextSectorName: nextSector.name,
			nextSectorHasBoss: nextSector.boss !== null,
			waveIndex: sim.waveIndex,
			waveProgress: sim.getSectorProgress(),
			elapsedMs: sim.elapsedMs,
			endlessMode: sim.endlessMode,
			dailyMode: sim.dailyMode,
			bossRush: sim.bossRush,
			victory: sim.victory,
			player: sim.player,
			stats,
			bossSlot: sim.bossSlot,
			bannerKicker: sim.bannerKicker,
			bannerTitle: sim.bannerTitle,
			bannerDanger: sim.bannerDanger,
			bannerRemaining: sim.bannerRemaining,
			hangarDraftChoices: sim.hangarDraftChoices,
			selectedDraftModule: sim.selectedDraftModule,
			economy: sim.economy,
			shotsFired: sim.shotsFired,
			shotsHit: sim.shotsHit,
			hullHits: sim.totalHullHits
		},
		out,
		powerupScratch
	);
}

export function sweepSimKills(
	sim: NebulaSimulation,
	stats: ComputedPlayerStats,
	rng: () => number,
	scratch: SweepMetrics,
	pacer?: DropPacerState
): void {
	const prevKills = sim.kills;
	scratch.kills = sim.kills;
	scratch.elitesDestroyed = sim.elitesDestroyed;
	scratch.bossesDefeated = sim.bossesDefeated;
	scratch.score = sim.score;
	scratch.combo = sim.combo;
	scratch.maxCombo = sim.maxCombo;
	scratch.comboTimer = sim.comboTimer;
	scratch.lastComboMilestone = sim.lastComboMilestone;
	sweepKilledEnemiesInPools(sim.pools, sim.player, stats, rng, sim.events, scratch, pacer);
	sim.kills = scratch.kills;
	sim.elitesDestroyed = scratch.elitesDestroyed;
	sim.bossesDefeated = scratch.bossesDefeated;
	sim.waveResolved += Math.max(0, scratch.kills - prevKills);
	sim.score = scratch.score;
	sim.combo = scratch.combo;
	sim.maxCombo = scratch.maxCombo;
	sim.comboTimer = scratch.comboTimer;
	sim.lastComboMilestone = scratch.lastComboMilestone;
	if (scratch.bossCleared) sim.bossSlot = null;
}

export function getFinalSectorCount(bossRush: boolean): number {
	return bossRush ? BOSS_RUSH_SECTORS.length : CAMPAIGN_SECTOR_COUNT;
}

export interface EncounterCallbacks {
	readonly rng: () => number;
	readonly allocUid: () => number;
	readonly onBanner: (kicker: string, title: string, danger: boolean, duration: number) => void;
	readonly onDamagePlayer: (amount: number) => void;
	readonly onQueueWave: (waveIdx: number, announce: boolean) => void;
	readonly onSectorCleared: (isFinalVictory: boolean) => void;
	readonly onCampaignVictory: () => void;
}

export function stepSimEncounter(
	sim: NebulaSimulation,
	dt: number,
	effDt: number,
	activeCount: number,
	cb: EncounterCallbacks,
	hostScratch?: WaveStepHost
): void {
	const waveState = hostScratch ?? {
		pools: sim.pools,
		telegraphs: sim.telegraphs,
		events: sim.events,
		player: sim.player,
		difficulty: sim.difficulty,
		currentSector: sim.currentSector,
		sectorIndex: sim.sectorIndex,
		waveIndex: sim.waveIndex,
		spawnQueue: sim.spawnQueue,
		spawnTimer: sim.spawnTimer,
		waveClearDelay: sim.waveClearDelay,
		waveExpected: sim.waveExpected,
		waveSpawned: sim.waveSpawned,
		waveResolved: sim.waveResolved,
		waveFallbackTimer: sim.waveFallbackTimer,
		bossSpawned: sim.bossSpawned,
		bossWarningIssued: sim.bossWarningIssued,
		bossSlot: sim.bossSlot,
		bossRush: sim.bossRush,
		endlessMode: sim.endlessMode,
		finalSectorCount: getFinalSectorCount(sim.bossRush),
		rng: cb.rng,
		allocUid: cb.allocUid,
		onBanner: cb.onBanner,
		onDamagePlayer: cb.onDamagePlayer,
		onQueueWave: cb.onQueueWave,
		onSectorCleared: cb.onSectorCleared,
		onCampaignVictory: cb.onCampaignVictory
	};
	waveState.player = sim.player;
	waveState.difficulty = sim.difficulty;
	waveState.currentSector = sim.currentSector;
	waveState.sectorIndex = sim.sectorIndex;
	waveState.waveIndex = sim.waveIndex;
	waveState.spawnQueue = sim.spawnQueue;
	waveState.spawnTimer = sim.spawnTimer;
	waveState.waveClearDelay = sim.waveClearDelay;
	waveState.waveExpected = sim.waveExpected;
	waveState.waveSpawned = sim.waveSpawned;
	waveState.waveResolved = sim.waveResolved;
	waveState.waveFallbackTimer = sim.waveFallbackTimer;
	waveState.bossSpawned = sim.bossSpawned;
	waveState.bossWarningIssued = sim.bossWarningIssued;
	waveState.bossSlot = sim.bossSlot;
	waveState.bossRush = sim.bossRush;
	waveState.endlessMode = sim.endlessMode;
	waveState.finalSectorCount = getFinalSectorCount(sim.bossRush);
	stepWavesAndEnemies(waveState, dt, effDt, activeCount);
	sim.spawnTimer = waveState.spawnTimer;
	sim.waveClearDelay = waveState.waveClearDelay;
	sim.waveSpawned = waveState.waveSpawned;
	sim.waveResolved = waveState.waveResolved;
	sim.waveFallbackTimer = waveState.waveFallbackTimer;
	sim.bossSpawned = waveState.bossSpawned;
	sim.bossWarningIssued = waveState.bossWarningIssued;
	sim.bossSlot = waveState.bossSlot;
}

export function stepWavesAndEnemies(
	host: WaveStepHost,
	dt: number,
	effDt: number,
	activeCount: number
): void {
	const diff = DIFFICULTIES[host.difficulty];
	stepSpawnTelegraphs(
		host.telegraphs,
		host.pools,
		effDt,
		host.sectorIndex,
		diff,
		host.rng,
		host.allocUid
	);

	if (host.spawnQueue.length > 0) {
		host.spawnTimer -= effDt;
		if (host.spawnTimer <= 0) {
			const next = host.spawnQueue.pop();
			const waveDef = host.currentSector.waves[host.waveIndex];
			if (next && waveDef) {
				spawnNextFromQueue(
					next,
					waveDef.formation,
					host.telegraphs,
					host.pools,
					host.sectorIndex,
					diff,
					host.rng,
					host.allocUid,
					host.waveIndex
				);
				host.waveSpawned += 1;
			}
			const cadenceScale =
				Math.sqrt(diff.spawnMult) * (1 + host.waveIndex * 0.08 + host.sectorIndex * 0.04);
			host.spawnTimer = waveDef ? Math.max(0.2, waveDef.interval / cadenceScale) : 0.36;
		}
	} else if (activeCount === 0 && countActiveTelegraphs(host.telegraphs) === 0) {
		host.waveFallbackTimer = 0;
		stepClearedWave(host, dt, diff);
	} else if (
		host.waveIndex + 1 < host.currentSector.waves.length &&
		host.waveExpected >= 8 &&
		host.waveResolved >= Math.ceil(host.waveExpected * 0.75)
	) {
		// 75% early-wave trigger with 6.0s max-wait fallback so stragglers never stall the stage
		host.waveFallbackTimer += dt;
		if (host.waveFallbackTimer >= 6.0) {
			host.waveFallbackTimer = 0;
			host.onQueueWave(host.waveIndex + 1, true);
		}
	}

	for (let i = 0; i < host.pools.enemies.length; i += 1) {
		const e = host.pools.enemies[i];
		if (!e.active || e.pendingKill) continue;
		stepEnemyAI(
			e,
			host.player,
			diff,
			dt,
			effDt,
			host.pools,
			host.rng,
			host.events,
			host.allocUid,
			host.sectorIndex,
			activeCount,
			(name, phase) => host.onBanner(name.toUpperCase(), `PHASE ${phase} OVERDRIVE`, true, 1.7),
			host.waveIndex
		);
		if (!e.isBoss && e.y > NEBULA_WORLD_H + 72) {
			e.active = false;
			host.waveResolved += 1;
			continue;
		}
		const hitR = e.radius + host.player.radius * 0.78;
		const dx = e.x - host.player.x;
		const dy = e.y - host.player.y;
		if (dx * dx + dy * dy <= hitR * hitR) {
			host.onDamagePlayer(e.isBoss ? 30 : 22);
			if (!e.isBoss) {
				markEnemyDamaged(e, 50, '#d66970', host.pools, host.rng, host.events);
			}
		}
	}
}

function stepClearedWave(
	host: WaveStepHost,
	dt: number,
	diff: (typeof DIFFICULTIES)[DifficultyId]
): void {
	const dec = evaluateWaveClear(
		host.waveClearDelay,
		dt,
		host.waveIndex,
		host.currentSector.waves.length,
		host.currentSector.boss !== null,
		host.bossSpawned,
		host.bossWarningIssued
	);
	host.waveClearDelay = dec.nextDelay;
	if (dec.action === 'next-wave') {
		host.onQueueWave(host.waveIndex + 1, true);
	} else if (dec.action === 'boss-warning' && host.currentSector.boss) {
		host.bossWarningIssued = true;
		host.events.bossWarning = true;
		host.onBanner(
			host.bossRush ? 'BOSS RUSH · DREADNOUGHT' : 'WARNING · HOSTILE DREADNOUGHT',
			host.currentSector.boss.name.toUpperCase(),
			true,
			1.8
		);
	} else if (dec.action === 'spawn-boss') {
		host.bossSpawned = true;
		host.bossSlot = spawnSectorBoss(
			host.pools,
			host.currentSector,
			host.bossRush ? host.sectorIndex * 2 + 1 : host.sectorIndex,
			diff,
			host.events,
			host.allocUid
		);
	} else if (dec.action === 'sector-done') {
		const isFinalVictory =
			host.sectorIndex === host.finalSectorCount - 1 && (host.bossRush || !host.endlessMode);
		host.onSectorCleared(isFinalVictory);
		if (isFinalVictory) {
			host.onCampaignVictory();
		}
	}
}
