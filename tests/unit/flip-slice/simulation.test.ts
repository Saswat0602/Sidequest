import { describe, expect, it } from 'vitest';
import {
	computeFlipSliceMaxPlausibleScore,
	computeMinFlipSliceRunMs,
	evaluateFlipSliceMedal,
	evaluateFlipSliceRank
} from '#lib/games/flip-slice/game/rules.js';
import { FlipSliceSimulation } from '#lib/games/flip-slice/game/simulation.js';
import type { FlipSliceStageDef } from '#lib/games/flip-slice/game/types.js';
import { FIXED_DT } from '#lib/platform/loop.js';

function makeTestStage(): FlipSliceStageDef {
	return {
		stageId: 'fs_test',
		index: 0,
		title: 'Test Corridor',
		biome: 'steel',
		lengthPx: 1200,
		spawn: [100, 380],
		targets: [
			{ kind: 'neon_cube', x: 180, y: 310, baseScore: 100, coinValue: 2 },
			{ kind: 'armored_core', x: 320, y: 310, baseScore: 450, coinValue: 14 },
			{ kind: 'crystal_prism', x: 460, y: 310, baseScore: 350, coinValue: 10 }
		],
		platformsAndHazards: [
			{ kind: 'landing_pad', x: 100, y: 460, width: 180, height: 28 },
			{ kind: 'bounce_pad', x: 640, y: 500, width: 110, height: 24, bounceImpulseY: 820 },
			{ kind: 'spike_beam', x: 800, y: 500, width: 90, height: 26 }
		],
		gates: [{ x: 540, y: 300, height: 240, multiplier: 5, sprite: 'gate_multiplier_x5' }],
		finishTowerX: 980,
		finishTowerSegments: [
			{ label: 'x10', mult: 10, yMin: 0, yMax: 200 },
			{ label: 'x5', mult: 5, yMin: 200, yMax: 380 },
			{ label: 'x2', mult: 2, yMin: 380, yMax: 600 }
		]
	};
}

function makeSim(bladeId: 'tactical_tanto' | 'crimson_cleaver' = 'tactical_tanto') {
	const stage = makeTestStage();
	const sim = new FlipSliceSimulation(stage);
	sim.loadStage(stage, 'campaign', bladeId, 42, 'playing');
	return sim;
}

describe('FlipSliceSimulation 3-point blade physics, slicing, Fever & tower', () => {
	it('produces identical state for identical seed and flip cadence', () => {
		const run = () => {
			const sim = makeSim();
			for (let i = 0; i < 180; i += 1) {
				if (i === 5 || i === 32 || i === 65) sim.requestFlip();
				sim.step(FIXED_DT);
			}
			return sim.getSnapshot();
		};
		expect(run()).toEqual(run());
	});

	it('buffers taps during 38ms hit-stop and executes immediately afterward', () => {
		const sim = makeSim();
		sim.hitStopTimer = 0.03;
		sim.requestFlip();
		expect(sim.blade.stuck).toBe(true);
		sim.step(FIXED_DT);
		expect(sim.blade.stuck).toBe(true); // still in hitstop
		sim.step(FIXED_DT); // hitstop expires
		sim.step(FIXED_DT); // buffered flip fires
		expect(sim.blade.stuck).toBe(false);
		expect(sim.blade.vy).toBeLessThan(0);
	});

	it('emits flip event on the next step for immediate unbuffered clicks and keeps normal hit-stop crisp', () => {
		const sim = makeSim();
		sim.requestFlip();
		expect(sim.blade.stuck).toBe(false);
		const evFlip = sim.step(FIXED_DT);
		expect(evFlip.flipped).toBe(true);
		const evNext = sim.step(FIXED_DT);
		expect(evNext.flipped).toBe(false);

		const simSlice = makeSim();
		simSlice.blade.stuck = false;
		simSlice.blade.x = 180;
		simSlice.blade.y = 310;
		simSlice.blade.vx = 200;
		simSlice.blade.vy = 0;
		simSlice.blade.angularVel = 12;
		const evClean = simSlice.step(FIXED_DT);
		expect(evClean.slicedClean).toBe(true);
		expect(simSlice.hitStopTimer).toBeLessThanOrEqual(0.02);

		const simCrystal = makeSim();
		simCrystal.blade.stuck = false;
		simCrystal.blade.x = 460;
		simCrystal.blade.y = 310;
		simCrystal.blade.vx = 200;
		simCrystal.blade.vy = 0;
		simCrystal.blade.angularVel = 12;
		const evCrystal = simCrystal.step(FIXED_DT);
		expect(evCrystal.slicedCrystal).toBe(true);
		expect(simCrystal.hitStopTimer).toBeGreaterThanOrEqual(0.03);
	});

	it('clangs light blades below 12 rad/s on armored_core and cleaves with cleaver or Fever', () => {
		const simLight = makeSim();
		simLight.blade.stuck = false;
		simLight.blade.x = 320;
		simLight.blade.y = 310;
		simLight.blade.vx = 180;
		simLight.blade.vy = 0;
		simLight.blade.angularVel = 5;
		const evClang = simLight.step(FIXED_DT);
		expect(evClang.armorClang).toBe(true);
		expect(simLight.targets[1].sliced).toBe(false);
		expect(simLight.armorHintTimer).toBeGreaterThan(0);

		const simCleaver = makeSim('crimson_cleaver');
		simCleaver.blade.stuck = false;
		simCleaver.blade.x = 320;
		simCleaver.blade.y = 310;
		simCleaver.blade.vx = 180;
		simCleaver.blade.vy = 0;
		simCleaver.blade.angularVel = 4;
		const evSlice = simCleaver.step(FIXED_DT);
		expect(evSlice.slicedArmor).toBe(true);
		expect(simCleaver.targets[1].sliced).toBe(true);
	});

	it('sticks tip-down on landing_pad and bounces handle-first', () => {
		const simStick = makeSim();
		simStick.blade.stuck = false;
		simStick.blade.x = 100;
		simStick.blade.y = 408;
		simStick.blade.prevY = 390;
		simStick.blade.vy = 200;
		simStick.blade.angle = Math.PI; // tip pointing straight down
		const evStick = simStick.step(FIXED_DT);
		expect(evStick.padStick).toBe(true);
		expect(simStick.blade.stuck).toBe(true);

		const simBounce = makeSim();
		simBounce.blade.stuck = false;
		simBounce.blade.x = 100;
		simBounce.blade.y = 415;
		simBounce.blade.prevY = 390;
		simBounce.blade.vy = 240;
		simBounce.blade.angle = 0; // handle pointing down
		const evBounce = simBounce.step(FIXED_DT);
		expect(evBounce.handleBounce).toBe(true);
		expect(simBounce.blade.stuck).toBe(false);
		expect(simBounce.blade.vy).toBeLessThan(0);
	});

	it('multiplies score through multiplier gates and triggers finish tower slow-mo', () => {
		const sim = makeSim();
		sim.rawBankScore = 1000;
		sim.blade.stuck = false;
		sim.blade.x = 538;
		sim.blade.y = 300;
		sim.blade.vx = 240;
		const evGate = sim.step(FIXED_DT);
		expect(evGate.gateHigh).toBe(true);
		expect(sim.gateMultiplier).toBe(5);
		expect(sim.score).toBe(5000);

		// Cross finish tower in top x10 band
		sim.blade.x = 978;
		sim.blade.y = 120;
		sim.blade.vx = 240;
		const evTower = sim.step(FIXED_DT);
		expect(evTower.finishStick).toBe(true);
		expect(sim.phase).toBe('finish_slowmo');
		expect(sim.finishMultiplier).toBe(10);
		expect(sim.score).toBe(50_000);

		for (let i = 0; i < 40; i += 1) sim.step(FIXED_DT);
		expect(sim.phase).toBe('stage_clear');
	});

	it('shatters on spike_beam and computes rank/medal/anti-cheat bounds cleanly', () => {
		const sim = makeSim();
		sim.blade.stuck = false;
		sim.blade.x = 800;
		sim.blade.y = 500;
		const ev = sim.step(FIXED_DT);
		expect(ev.shattered).toBe(true);
		expect(sim.phase).toBe('shattered');
		expect(sim.failReason).toBe('hazard');

		expect(evaluateFlipSliceRank(3, 3, 8, 10)).toBe('S');
		expect(evaluateFlipSliceRank(1, 10, 1, 2)).toBe('C');
		expect(evaluateFlipSliceMedal(20_000, 'campaign')).toBe('gold');
		expect(computeMinFlipSliceRunMs(0, 'campaign')).toBe(2500);
		expect(computeFlipSliceMaxPlausibleScore(15, 5, 10, 20_000)).toBeGreaterThan(50_000);
	});
});
