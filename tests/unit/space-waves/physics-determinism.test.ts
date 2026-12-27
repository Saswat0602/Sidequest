import { describe, expect, it } from 'vitest';
import {
	CORNER_BEVEL_TOLERANCE,
	FATAL_CORE_RADIUS,
	SLIDE_HALO_RADIUS,
	WORLD_FLOOR_Y
} from '#lib/games/space-waves/game/constants.js';
import { WaveFixedAccumulator } from '#lib/games/space-waves/game/fixed-loop.js';
import { INPUT_KEY_SPACE, InputQueue } from '#lib/games/space-waves/game/input-queue.js';
import {
	computeBlocksPerBeat,
	computeFlatTunnelMinCps,
	computeTurnWindowMs,
	lintLevel
} from '#lib/games/space-waves/game/level-linter.js';
import { evalObstaclePos } from '#lib/games/space-waves/game/obstacle-eval.js';
import {
	resolveSlope45,
	sweptCircleHitsSpike,
	trySlideOnBlock
} from '#lib/games/space-waves/game/swept-collision.js';
import type { LevelDef } from '#lib/games/space-waves/game/types.js';
import { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import w101Raw from '#lib/games/space-waves/levels/world1/w1-01.json';

const w101 = w101Raw as LevelDef;

function makeLevel(overrides: Partial<LevelDef>): LevelDef {
	return {
		id: 'test',
		worldId: 'world1',
		index: 1,
		name: 'Test',
		difficulty: 'green',
		speedTier: 1.0,
		waveMode: 'normal',
		allowSafeSlide: true,
		bpm: 128,
		musicTrackId: 'bgm',
		lengthBlocks: 100,
		spawnY: 6.0,
		obstacles: [],
		...overrides
	};
}

function runTapeAtFps(fps: number, durationSec: number): { x: number; y: number } {
	const sim = new WaveSimulation();
	sim.loadLevel(makeLevel({ lengthBlocks: 200 }));
	const acc = new WaveFixedAccumulator();
	const queue = new InputQueue();
	const frameDt = 1 / fps;
	const events: [number, boolean][] = [
		[0.15, true],
		[0.52, false],
		[0.88, true],
		[1.19, false],
		[1.45, true]
	];
	let evIdx = 0;
	let t = 0;
	const totalFrames = Math.round(durationSec * fps);
	for (let f = 0; f < totalFrames; f += 1) {
		t += frameDt;
		while (evIdx < events.length && events[evIdx][0] <= t) {
			queue.setBit(INPUT_KEY_SPACE, events[evIdx][1], events[evIdx][0]);
			evIdx += 1;
		}
		acc.advance(frameDt, (simTime, dt) => {
			sim.step(queue.consumeUpTo(simTime), dt);
		});
	}
	return { x: sim.currX, y: sim.currY };
}

describe('Space Waves 240 Hz determinism, swept collision & level linter', () => {
	it('yields identical (x, y) coordinates across 30, 60, and 144 FPS schedules', () => {
		const r30 = runTapeAtFps(30, 1.5);
		const r60 = runTapeAtFps(60, 1.5);
		const r144 = runTapeAtFps(144, 1.5);
		expect(r30.x).toBeCloseTo(r60.x, 4);
		expect(r30.y).toBeCloseTo(r60.y, 4);
		expect(r60.x).toBeCloseTo(r144.x, 4);
		expect(r60.y).toBeCloseTo(r144.y, 4);
	});

	it('clamps a 5-second background tab stall safely without tunneling through solid walls', () => {
		const wallLevel = makeLevel({
			obstacles: [{ id: 'wall', type: 'block', x: 10, y: 0, w: 2, h: 12 }]
		});
		const sim = new WaveSimulation();
		sim.loadLevel(wallLevel);
		const acc = new WaveFixedAccumulator();
		let crashed = false;
		acc.advance(5.0, (_simTime, dt) => {
			if (sim.step(false, dt).crashed) crashed = true;
		});
		expect(sim.currX).toBeLessThan(1.0);
		expect(crashed).toBe(false);
	});

	it('forgivingly bevel-snaps ceiling slides over tiny lips (Level 39 fix)', () => {
		const slideOut = { clampedY: 0, didSlide: false, slideAngleRad: 0 };
		const ceilingBlock = { id: 'lip', type: 'block' as const, x: 10, y: 8.0, w: 4, h: 4 };
		// Player sliding along ceiling y = 8.0 + 0.04 overlap (inside CORNER_BEVEL_TOLERANCE = 0.06)
		const currY = 8.0 - FATAL_CORE_RADIUS + Math.min(0.04, CORNER_BEVEL_TOLERANCE);
		const ok = trySlideOnBlock(
			8.0 - SLIDE_HALO_RADIUS,
			10.5,
			currY,
			true,
			true,
			ceilingBlock,
			slideOut
		);
		expect(ok).toBe(true);
		expect(slideOut.clampedY).toBeCloseTo(8.0 - SLIDE_HALO_RADIUS, 5);
		expect(slideOut.slideAngleRad).toBe(0);
	});

	it('keeps inset spike tips safe to graze while core hits crash', () => {
		const spike = {
			id: 's',
			type: 'spike' as const,
			x: 10,
			y: 0,
			w: 1,
			h: 1,
			orientation: 'up' as const
		};
		// High graze right across the visual tip (y = 0.96)
		expect(sweptCircleHitsSpike(9.5, 0.96, 11.5, 0.96, spike)).toBe(false);
		// Solid hit right through the spike core (y = 0.4)
		expect(sweptCircleHitsSpike(9.5, 0.4, 11.5, 0.4, spike)).toBe(true);
	});

	it('kills immediately on floor/ceiling touch when allowSafeSlide is false (World 3 Lava Core)', () => {
		const lava = makeLevel({ allowSafeSlide: false, spawnY: WORLD_FLOOR_Y + 0.6 });
		const sim = new WaveSimulation();
		sim.loadLevel(lava);
		let crashed = false;
		for (let i = 0; i < 40; i += 1) {
			if (sim.step(false, 1 / 240).crashed) {
				crashed = true;
				break;
			}
		}
		expect(crashed).toBe(true);
	});

	it('keeps moving saw phase identical after Practice checkpoint restore and resets prev=curr', () => {
		const obs = {
			id: 'ms',
			type: 'movingSaw' as const,
			x: 20,
			y: 6,
			r: 1.0,
			motion: { kind: 'orbit' as const, orbitRadius: 2.0, freqHz: 0.5, phase: 0.4 }
		};
		const sim = new WaveSimulation();
		sim.loadLevel(makeLevel({ obstacles: [obs] }));
		for (let i = 0; i < 120; i += 1) sim.step(true, 1 / 240);
		const cp = sim.pushCheckpoint();
		const posAtCp = { x: 0, y: 0 };
		evalObstaclePos(obs, cp.elapsedLevelTime, posAtCp);

		for (let i = 0; i < 80; i += 1) sim.step(false, 1 / 240);
		sim.resetTo(cp.x, cp.y, cp.elapsedLevelTime, cp.isHolding);
		expect(sim.prevX).toBe(sim.currX);
		expect(sim.prevY).toBe(sim.currY);

		const posRestored = { x: 0, y: 0 };
		evalObstaclePos(obs, sim.elapsedLevelTime, posRestored);
		expect(posRestored.x).toBeCloseTo(posAtCp.x, 8);
		expect(posRestored.y).toBeCloseTo(posAtCp.y, 8);
	});

	it('manages Practice checkpoint stack in LIFO order and clears cleanly', () => {
		const sim = new WaveSimulation();
		sim.loadLevel(makeLevel({ lengthBlocks: 120 }));
		for (let i = 0; i < 60; i += 1) sim.step(true, 1 / 240);
		const cp1 = sim.pushCheckpoint();
		for (let i = 0; i < 60; i += 1) sim.step(false, 1 / 240);
		const cp2 = sim.pushCheckpoint();
		expect(sim.getCheckpoints().length).toBe(2);

		const popped = sim.popCheckpoint();
		expect(popped?.x).toBe(cp2.x);
		expect(popped?.elapsedLevelTime).toBe(cp2.elapsedLevelTime);
		expect(sim.getCheckpoints()[0]?.x).toBe(cp1.x);

		sim.clearCheckpoints();
		expect(sim.getCheckpoints().length).toBe(0);
	});

	it('validates w1-01.json cleanly with LevelLinter and flags tight gaps assigned to green', () => {
		const okReport = lintLevel(w101);
		expect(okReport.ok).toBe(true);
		expect(okReport.blocksPerBeat).toBeCloseTo(computeBlocksPerBeat(10.386, 128), 4);
		expect(computeTurnWindowMs(3.5, 10.386)).toBeGreaterThan(120);
		expect(computeFlatTunnelMinCps(3.5, 10.386)).toBeLessThan(3.5);

		const badGreen = makeLevel({
			difficulty: 'green',
			obstacles: [
				{ id: 'bot', type: 'block', x: 10, y: 0, w: 6, h: 5 },
				{ id: 'top', type: 'block', x: 10, y: 6.2, w: 6, h: 5.8 }
			]
		});
		expect(lintLevel(badGreen).ok).toBe(false);
	});

	it('matches slope45 collision exactly to drawn triangles for all 4 orientations (no phantom mid-air crash)', () => {
		const out = { clampedY: 0, didSlide: false, slideAngleRad: 0 };
		const cases: Array<{
			orient: 'tl' | 'br' | 'bl' | 'tr';
			x: number;
			y: number;
			air: [number, number];
			solid: [number, number];
			slide: [number, number, boolean];
		}> = [
			// w1-01 s1: bottom-right ramp rising right; top-left is open air
			{ orient: 'tl', x: 46, y: 0, air: [46.2, 3.0], solid: [49.4, 0.8], slide: [47.0, 1.2, true] },
			// w1-01 s2: top-left ceiling ramp; bottom-right is open air
			{
				orient: 'br',
				x: 46,
				y: 8,
				air: [49.5, 9.0],
				solid: [46.6, 11.2],
				slide: [47.2, 8.95, true]
			},
			// bottom-left floor ramp; top-right is open air
			{
				orient: 'bl',
				x: 10,
				y: 0,
				air: [13.5, 3.2],
				solid: [10.6, 0.8],
				slide: [11.0, 3.25, false]
			},
			// top-right ceiling ramp; bottom-left is open air
			{
				orient: 'tr',
				x: 10,
				y: 8,
				air: [10.6, 8.8],
				solid: [13.4, 11.2],
				slide: [12.0, 9.75, false]
			}
		];

		for (const c of cases) {
			const obs = {
				id: `s_${c.orient}`,
				type: 'slope45' as const,
				x: c.x,
				y: c.y,
				w: 4,
				h: 4,
				orientation: c.orient,
				slideable: true
			};
			expect(
				resolveSlope45(c.air[0] - 0.04, c.air[1], c.air[0], c.air[1], false, 1, true, obs, out),
				`${c.orient} open air must NOT crash`
			).toBe(0);
			expect(
				resolveSlope45(
					c.solid[0] - 0.04,
					c.solid[1],
					c.solid[0],
					c.solid[1],
					false,
					1,
					true,
					obs,
					out
				),
				`${c.orient} solid interior MUST crash`
			).toBe(2);
			expect(
				resolveSlope45(
					c.slide[0] - 0.04,
					c.slide[1],
					c.slide[0],
					c.slide[1],
					c.slide[2],
					1,
					true,
					obs,
					out
				),
				`${c.orient} parallel approach MUST slide safely`
			).toBe(1);
		}
	});

	it('consumes input immediately on the first tick after reset and after clamped stalls', () => {
		const queue = new InputQueue();
		const acc = new WaveFixedAccumulator();
		acc.reset(0);
		queue.clearAll(0);

		// Simulate immediate press when transitioning READY -> PLAYING (mapped offset = 0)
		queue.setBit(INPUT_KEY_SPACE, true, acc.getSimTimeSec());
		let firstTickHolding = false;
		let checked = false;
		acc.advance(1 / 60, (simTime) => {
			const h = queue.consumeUpTo(simTime);
			if (!checked) {
				checked = true;
				firstTickHolding = h;
			}
		});
		expect(firstTickHolding).toBe(true);

		// Simulate 200ms stall clamped to 50ms: relative-mapped release consumes on VERY next frame
		const simNow = acc.getSimTimeSec();
		const maxOffset = Math.min(0.02, (1 / 60) * 0.72);
		queue.setBit(INPUT_KEY_SPACE, false, simNow + maxOffset);
		let finalHolding = true;
		acc.advance(0.2, (simTime) => {
			finalHolding = queue.consumeUpTo(simTime);
		});
		expect(finalHolding).toBe(false);
	});

	it('resolves spikeStrip per tooth, orbMine collision, and starCoin pickup cleanly', () => {
		const sim = new WaveSimulation();
		sim.loadLevel(
			makeLevel({
				spawnY: 1.5,
				lengthBlocks: 40,
				obstacles: [{ id: 'sc1', type: 'starCoin', x: 1.2, y: 1.8, r: 0.55 }]
			})
		);
		let gotCoin = false;
		for (let i = 0; i < 60; i += 1) {
			const ev = sim.step(true, 1 / 240);
			if (ev.starCoinsPicked > 0) gotCoin = true;
		}
		expect(gotCoin).toBe(true);

		const stripSim = new WaveSimulation();
		stripSim.loadLevel(
			makeLevel({
				spawnY: 0.9,
				lengthBlocks: 40,
				obstacles: [{ id: 'st1', type: 'spikeStrip', x: 1.0, y: 0.5, count: 4, orientation: 'up' }]
			})
		);
		let hitStrip = false;
		for (let i = 0; i < 80; i += 1) {
			const ev = stripSim.step(false, 1 / 240);
			if (ev.crashed) {
				hitStrip = true;
				break;
			}
		}
		expect(hitStrip).toBe(true);

		const mineSim = new WaveSimulation();
		mineSim.loadLevel(
			makeLevel({
				spawnY: 6.0,
				lengthBlocks: 40,
				obstacles: [{ id: 'm1', type: 'orbMine', x: 1.5, y: 6.0, r: 0.7 }]
			})
		);
		let hitMine = false;
		for (let i = 0; i < 80; i += 1) {
			const ev = mineSim.step(i % 2 === 0, 1 / 240);
			if (ev.crashed) {
				hitMine = true;
				break;
			}
		}
		expect(hitMine).toBe(true);
	});
});
