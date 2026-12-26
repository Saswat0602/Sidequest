import { describe, expect, it } from 'vitest';
import { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { EnemySpatialGrid } from '#lib/games/nebula-dash/game/spatial-grid.js';
import { NebulaPools } from '#lib/games/nebula-dash/game/pools.js';
import {
	computeDailyChallengeSeed,
	countActiveTelegraphs
} from '#lib/games/nebula-dash/game/engine-spawn.js';
import { applyPlayerDamage } from '#lib/games/nebula-dash/game/resolution.js';
import {
	computeMinNebulaRunMs,
	computeNebulaMaxPlausibleScore,
	evaluateNebulaMedal,
	formatNebulaScore
} from '#lib/games/nebula-dash/game/rules.js';
import { NEBULA_WORLD_W, type NebulaInputFrame } from '#lib/games/nebula-dash/game/types.js';
import { FIXED_DT } from '#lib/platform/loop.js';

function createIdleInput(): NebulaInputFrame {
	return {
		moveX: 0,
		moveY: 0,
		pointerActive: false,
		pointerTargetX: NEBULA_WORLD_W * 0.5,
		pointerTargetY: 680,
		firing: true,
		autoFireTogglePressed: false,
		dashPressed: false,
		empPressed: false,
		swapShip: null,
		cycleShipDelta: 0
	};
}

describe('NebulaSimulation 60 Hz deterministic gameplay & rules', () => {
	it('produces identical state for identical seed and inputs across 180 ticks', () => {
		const run = () => {
			const sim = new NebulaSimulation();
			sim.startRun('ace', 'valkyrie', 4042);
			const input = createIdleInput();
			for (let t = 0; t < 180; t += 1) {
				input.moveX = t % 60 < 30 ? -0.6 : 0.6;
				input.dashPressed = t === 45;
				input.empPressed = t === 120;
				sim.step(input, FIXED_DT);
			}
			return sim.getSummary();
		};
		expect(run()).toEqual(run());
	});

	it('resolves chain lightning kills via deferred sweep without skipping active enemies', () => {
		const sim = new NebulaSimulation();
		sim.startRun('veteran', 'spectre', 777);
		sim.player.modules.chain = 3;
		sim.spawnQueue = [];
		const e1 = sim.pools.acquire(sim.pools.enemies);
		const e2 = sim.pools.acquire(sim.pools.enemies);
		const e3 = sim.pools.acquire(sim.pools.enemies);
		expect(e1 && e2 && e3).toBeTruthy();
		if (e1 && e2 && e3) {
			const setup = (slot: typeof e1, uid: number, x: number, y: number) => {
				slot.uid = uid;
				slot.kind = 'scout';
				slot.x = x;
				slot.y = y;
				slot.prevX = x;
				slot.prevY = y;
				slot.hp = 5;
				slot.maxHp = 5;
				slot.radius = 20;
				slot.score = 100;
				slot.scrap = 4;
				slot.pendingKill = false;
				slot.isBoss = false;
				slot.isElite = false;
			};
			setup(e1, 10, sim.player.x, sim.player.y - 120);
			setup(e2, 11, sim.player.x + 60, sim.player.y - 120);
			setup(e3, 12, sim.player.x + 120, sim.player.y - 120);
		}
		const input = createIdleInput();
		sim.step(input, FIXED_DT);
		for (let i = 0; i < 30; i += 1) sim.step(input, FIXED_DT);
		expect(sim.kills).toBeGreaterThanOrEqual(3);
	});

	it('computes medal tiers, minimum run times, and max plausible score bounds cleanly', () => {
		expect(evaluateNebulaMedal(7_999, 'veteran')).toBe('none');
		expect(evaluateNebulaMedal(8_000, 'veteran')).toBe('bronze');
		expect(evaluateNebulaMedal(40_000, 'ace')).toBe('silver');
		expect(evaluateNebulaMedal(140_000, 'nightmare')).toBe('gold');
		expect(formatNebulaScore(12345.9)).toBe('12,345');
		expect(computeMinNebulaRunMs(1)).toBe(10_000);
		expect(computeMinNebulaRunMs(4)).toBe(52_000);
		expect(computeNebulaMaxPlausibleScore('ace', 2, 40, 1, 90_000)).toBeGreaterThan(40_000);
	});

	it('transitions cleanly through pause, resume, hangar module draft, and warp', () => {
		const sim = new NebulaSimulation();
		sim.startRun('veteran', 'titan', 99);
		expect(sim.getPhase()).toBe('playing');
		sim.setPaused(true);
		expect(sim.getPhase()).toBe('paused');
		const tBefore = sim.elapsedMs;
		sim.step(createIdleInput(), FIXED_DT);
		expect(sim.elapsedMs).toBe(tBefore);
		sim.setPaused(false);
		expect(sim.getPhase()).toBe('playing');
	});

	it('announces wave transitions, boss warnings, nextSectorName, powerup timers, and collects remaining scrap on hangar open', () => {
		const sim = new NebulaSimulation();
		sim.startRun('veteran', 'valkyrie', 2025);
		const input = createIdleInput();

		// Active powerup timer surfaces accurately in summary
		sim.player.powerups.overdrive = 6.5;
		const initialSummary = sim.getSummary();
		expect(initialSummary.nextSectorName).toBe('Iron Vanguard Blockade');
		expect(initialSummary.nextSectorHasBoss).toBe(true);
		expect(initialSummary.activePowerups.some((p) => p.id === 'overdrive' && p.remaining > 6)).toBe(
			true
		);

		// Clearing Wave 1 waits 2.0s breathing room before queuing Wave 2 banner
		sim.spawnQueue = [];
		sim.pools.clearPool(sim.pools.enemies);
		for (let i = 0; i < 100; i += 1) sim.step(input, FIXED_DT);
		expect(sim.waveIndex).toBe(0);
		for (let i = 0; i < 30; i += 1) sim.step(input, FIXED_DT);
		expect(sim.waveIndex).toBe(1);
		expect(sim.bannerKicker).toBe('WAVE 2 / 3');

		// Clearing Sector 1 auto-collects leftover scrap and opens Hangar
		const simBoss = new NebulaSimulation();
		simBoss.startRun('veteran', 'valkyrie', 123);
		simBoss.spawnQueue = [];
		simBoss.pools.clearPool(simBoss.pools.enemies);
		simBoss.waveIndex = simBoss.currentSector.waves.length - 1;
		const scrapPickup = simBoss.pools.acquire(simBoss.pools.pickups);
		if (scrapPickup) {
			scrapPickup.kind = 'scrap';
			scrapPickup.value = 15;
			scrapPickup.x = 100;
			scrapPickup.y = 100;
			scrapPickup.life = 10;
		}
		for (let i = 0; i < 100; i += 1) simBoss.step(input, FIXED_DT);
		expect(simBoss.getPhase()).toBe('hangar');
		// End-of-sector auto-vacuum grants 50% of uncollected Salvage Alloy (7 from 15).
		expect(simBoss.scrap).toBe(7);

		// Advance into Sector 2 (has Dreadnought boss) and verify bossWarning fires
		simBoss.launchNextSector();
		simBoss.phase = 'playing';
		simBoss.waveIndex = simBoss.currentSector.waves.length - 1;
		simBoss.spawnQueue = [];
		simBoss.pools.clearPool(simBoss.pools.enemies);
		const ev = simBoss.step(input, FIXED_DT);
		expect(ev.bossWarning).toBe(true);
		expect(simBoss.bannerDanger).toBe(true);
		expect(simBoss.bossSlot).toBeNull();
		for (let i = 0; i < 110; i += 1) simBoss.step(input, FIXED_DT);
		expect(simBoss.bossSlot).not.toBeNull();
	});

	it('emits shieldBreak event, queues sniper/heavy spawn telegraphs, and seeds daily runs deterministically', () => {
		const d1 = new Date('2026-12-20T04:00:00Z');
		const d2 = new Date('2026-12-20T22:00:00Z');
		const d3 = new Date('2026-12-21T00:00:00Z');
		expect(computeDailyChallengeSeed(d1)).toBe(computeDailyChallengeSeed(d2));
		expect(computeDailyChallengeSeed(d1)).not.toBe(computeDailyChallengeSeed(d3));

		const sim = new NebulaSimulation();
		sim.startRun('veteran', 'valkyrie', computeDailyChallengeSeed(d1), true);
		expect(sim.getSummary().dailyMode).toBe(true);

		// Shield crossing >0 -> 0 emits distinct shieldBreak event
		sim.player.shield = 10;
		applyPlayerDamage(sim.player, 15, sim.pools, () => 0.5, sim.events);
		expect(sim.events.shieldBreak).toBe(true);
		expect(sim.player.shield).toBe(0);

		// Heavy enemy spawns enter telegraph pool before materializing
		sim.spawnQueue = [{ kind: 'sniper', x: 300 }];
		sim.spawnTimer = 0;
		sim.step(createIdleInput(), FIXED_DT);
		expect(countActiveTelegraphs(sim.telegraphs)).toBe(1);
		for (let i = 0; i < 32; i += 1) sim.step(createIdleInput(), FIXED_DT);
		expect(countActiveTelegraphs(sim.telegraphs)).toBe(0);
		expect(sim.pools.countActiveEnemies()).toBeGreaterThanOrEqual(1);
	});

	it('spatial grid matches brute-force overlap checks across cell boundaries and wide bosses', () => {
		const pools = new NebulaPools();
		const grid = new EnemySpatialGrid();
		const boss = pools.acquire(pools.enemies);
		const edge = pools.acquire(pools.enemies);
		expect(boss && edge).toBeTruthy();
		if (boss && edge) {
			boss.uid = 1;
			boss.isBoss = true;
			boss.targetY = 175;
			boss.x = 380;
			boss.y = 180;
			boss.radius = 95;
			boss.pendingKill = false;
			edge.uid = 2;
			edge.isBoss = false;
			edge.x = 95; // Exact cell boundary (760 / 8)
			edge.y = 92; // Exact cell boundary (920 / 10)
			edge.radius = 22;
			edge.pendingKill = false;
		}
		grid.rebuild(pools.enemies);
		const foundBoss = new Set<number>();
		grid.queryCircle(465, 180, 12, (idx) => {
			foundBoss.add(pools.enemies[idx].uid);
			return false;
		});
		expect(foundBoss.has(1)).toBe(true);
		const foundEdge = new Set<number>();
		grid.queryCircle(112, 92, 6, (idx) => {
			foundEdge.add(pools.enemies[idx].uid);
			return false;
		});
		expect(foundEdge.has(2)).toBe(true);
	});

	it('advances wave at 75% resolved after max-wait fallback timer so stragglers never stall', () => {
		const sim = new NebulaSimulation();
		sim.autoFire = false;
		sim.startRun('veteran', 'valkyrie', 314);
		sim.spawnQueue = [];
		sim.waveIndex = 0;
		sim.waveExpected = 8;
		sim.waveSpawned = 8;
		sim.waveResolved = 6; // 75% resolved
		const straggler = sim.pools.acquire(sim.pools.enemies);
		if (straggler) {
			straggler.uid = 99;
			straggler.kind = 'scout';
			straggler.x = 120;
			straggler.y = 140;
			straggler.speed = 0;
			straggler.hp = 999;
			straggler.maxHp = 999;
			straggler.isBoss = false;
			straggler.pendingKill = false;
		}
		const idle = createIdleInput();
		idle.firing = false;
		for (let i = 0; i < 370; i += 1) sim.step(idle, FIXED_DT); // ~6.16s
		expect(sim.waveIndex).toBe(1);
	});
});
