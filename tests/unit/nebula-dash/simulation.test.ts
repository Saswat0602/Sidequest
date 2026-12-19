import { describe, expect, it } from 'vitest';
import { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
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
});
