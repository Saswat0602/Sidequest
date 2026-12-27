import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '#lib/games/space-waves/game/constants.js';
import { EndlessGenerator } from '#lib/games/space-waves/game/endless-generator.js';
import type { EndlessChunkDef, LevelDef, ObstacleDef } from '#lib/games/space-waves/game/types.js';
import { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import endlessChunksRaw from '#lib/games/space-waves/levels/endless-chunks.json';
import { loadAllClassicLevels } from '#lib/games/space-waves/levels/level-loader.js';
import {
	computeClassicRunReward,
	SW_TRAIL_CATALOG
} from '#lib/games/space-waves/progression/economy.js';

const ENDLESS_CHUNKS = endlessChunksRaw as readonly EndlessChunkDef[];

function cloneSimState(sim: WaveSimulation): {
	x: number;
	y: number;
	t: number;
	holding: boolean;
	sliding: boolean;
} {
	return {
		x: sim.currX,
		y: sim.currY,
		t: sim.elapsedLevelTime,
		holding: sim.isHolding,
		sliding: sim.isSliding
	};
}

/**
 * Simple lookahead survival bot for sanity-checking level corridor geometry.
 * Evaluates short hold vs release branches every few ticks (zero backtracking).
 */
function canBotClearSegment(
	level: LevelDef,
	maxSec: number
): {
	cleared: boolean;
	bestPct: number;
	crashAtX: number;
} {
	const sim = new WaveSimulation();
	const probe = new WaveSimulation();
	sim.loadLevel(level, false);
	probe.loadLevel(level, false);

	const totalTicks = Math.ceil(maxSec / FIXED_DT);
	let bestX = 0;

	const decideHold = (): boolean => {
		const base = cloneSimState(sim);
		const horizons = [12, 24, 38, 56];
		let scoreHold = 0;
		let scoreDrop = 0;

		for (const h of horizons) {
			probe.resetTo(base.x, base.y, base.t, base.holding);
			let alive = true;
			for (let k = 0; k < h; k += 1) {
				if (probe.step(true, FIXED_DT).crashed) {
					alive = false;
					break;
				}
			}
			if (alive) scoreHold += h;

			probe.resetTo(base.x, base.y, base.t, base.holding);
			alive = true;
			for (let k = 0; k < h; k += 1) {
				if (probe.step(false, FIXED_DT).crashed) {
					alive = false;
					break;
				}
			}
			if (alive) scoreDrop += h;
		}
		if (scoreHold !== scoreDrop) return scoreHold > scoreDrop;
		// Tie-breaker: steer toward center corridor
		return sim.currY < 6.0;
	};

	let currentHold = false;
	for (let i = 0; i < totalTicks; i += 1) {
		if (i % 4 === 0) currentHold = decideHold();
		const ev = sim.step(currentHold, FIXED_DT);
		if (sim.currX > bestX) bestX = sim.currX;
		if (ev.finished) {
			return { cleared: true, bestPct: 100, crashAtX: -1 };
		}
		if (ev.crashed) {
			return {
				cleared: false,
				bestPct: sim.getProgressPct(),
				crashAtX: Number(sim.currX.toFixed(1))
			};
		}
	}
	return {
		cleared: false,
		bestPct: Math.floor((bestX / level.lengthBlocks) * 100),
		crashAtX: bestX
	};
}

describe('Space Waves runtime integration & geometry checks', () => {
	it('emits pickedDiamondIds and preserves collected state across Endless streaming updates', () => {
		const sim = new WaveSimulation();
		const base: LevelDef = {
			id: 'endless',
			worldId: 'world1',
			index: 0,
			name: 'Endless',
			difficulty: 'green',
			speedTier: 1.0,
			waveMode: 'normal',
			allowSafeSlide: true,
			bpm: 128,
			musicTrackId: 'bgm',
			lengthBlocks: 40,
			spawnY: 6.0,
			obstacles: []
		};
		sim.loadLevel(base, true);
		const d1: ObstacleDef = { id: 'dm_1', type: 'diamond', x: 1.0, y: 7.0, r: 0.6 };
		const collected = new Set<string>();
		sim.setEndlessObstacles([d1], collected);

		let sawId = '';
		for (let i = 0; i < 60; i += 1) {
			const ev = sim.step(true, FIXED_DT);
			if (ev.pickedDiamondIds.length > 0) {
				sawId = ev.pickedDiamondIds[0];
				collected.add(sawId);
			}
		}
		expect(sawId).toBe('dm_1');

		const prevX = sim.currX;
		const prevY = sim.currY;
		// Refreshing obstacles must NOT teleport player or re-enable already-collected diamonds
		sim.setEndlessObstacles([d1], collected);
		expect(sim.currX).toBe(prevX);
		expect(sim.currY).toBe(prevY);

		// Flying past base.lengthBlocks must NOT end Endless mode
		for (let i = 0; i < 1200; i += 1) {
			const ev = sim.step(sim.currY < 6.0, FIXED_DT);
			expect(ev.finished).toBe(false);
		}
		expect(sim.currX).toBeGreaterThan(base.lengthBlocks);
	});

	it('streams Endless chunks seamlessly from EndlessGenerator with valid geometry', () => {
		const gen = new EndlessGenerator(ENDLESS_CHUNKS, 4242);
		expect(gen.update(0)).toBe(true);
		const active = gen.getActive();
		expect(active.length).toBeGreaterThanOrEqual(3);
		const flat = active.flatMap((c) => c.obstacles);
		expect(flat.length).toBeGreaterThan(5);
		expect(gen.update(0)).toBe(false);
		expect(gen.update(120)).toBe(true);
	});

	it('awards Classic crash PB-delta once without double-paying replays', () => {
		const first = computeClassicRunReward(0, 40, 'yellow');
		const worse = computeClassicRunReward(40, 25, 'yellow');
		const better = computeClassicRunReward(40, 65, 'yellow');
		const clear = computeClassicRunReward(65, 100, 'yellow');
		expect(first).toBe(80);
		expect(worse).toBe(0);
		expect(better).toBe(50);
		expect(clear).toBe(70 + 100);
		expect(SW_TRAIL_CATALOG.every((t) => t.alpha > 0 && t.alpha <= 1)).toBe(true);
	});

	it('proves all 35 Classic levels are genuinely clearable to 100% with a 240 Hz bot', async () => {
		const levels = await loadAllClassicLevels();
		expect(levels.length).toBe(35);
		const failed: string[] = [];

		for (const level of levels) {
			const res = canBotClearSegment(level, 38);
			if (!res.cleared) {
				failed.push(`${level.id} (best=${res.bestPct}%, crashX=${res.crashAtX})`);
			}
		}
		expect(failed, `Unclearable levels: ${failed.join(', ')}`).toEqual([]);
	});

	it('proves Endless chunk streaming survives 30+ meters with the 240 Hz bot', () => {
		const gen = new EndlessGenerator(ENDLESS_CHUNKS, 777);
		const base: LevelDef = {
			id: 'endless',
			worldId: 'world1',
			index: 0,
			name: 'Endless',
			difficulty: 'green',
			speedTier: 1.0,
			waveMode: 'normal',
			allowSafeSlide: true,
			bpm: 128,
			musicTrackId: 'bgm',
			lengthBlocks: 9999,
			spawnY: 6.0,
			obstacles: []
		};
		const sim = new WaveSimulation();
		const probe = new WaveSimulation();
		sim.loadLevel(base, true);
		probe.loadLevel(base, true);
		const syncChunks = () => {
			if (!gen.update(Math.max(0, sim.currX - 6))) return;
			const flat = gen.getActive().flatMap((c) => c.obstacles);
			sim.setEndlessObstacles(flat);
			probe.setEndlessObstacles(flat);
		};
		syncChunks();

		let hold = false;
		for (let i = 0; i < 240 * 14; i += 1) {
			if (i % 4 === 0) {
				let sh = 0;
				let sd = 0;
				for (const h of [12, 24, 40]) {
					probe.resetTo(sim.currX, sim.currY, sim.elapsedLevelTime, sim.isHolding);
					let ok = true;
					for (let k = 0; k < h; k += 1)
						if (probe.step(true, FIXED_DT).crashed) {
							ok = false;
							break;
						}
					if (ok) sh += h;
					probe.resetTo(sim.currX, sim.currY, sim.elapsedLevelTime, sim.isHolding);
					ok = true;
					for (let k = 0; k < h; k += 1)
						if (probe.step(false, FIXED_DT).crashed) {
							ok = false;
							break;
						}
					if (ok) sd += h;
				}
				hold = sh !== sd ? sh > sd : sim.currY < 6.0;
			}
			const ev = sim.step(hold, FIXED_DT);
			expect(ev.crashed, `Endless crashed at x=${sim.currX.toFixed(1)}, m=${sim.getMeters()}`).toBe(
				false
			);
			expect(ev.finished).toBe(false);
			syncChunks();
		}
		expect(sim.getMeters()).toBeGreaterThanOrEqual(40);
	});
});
