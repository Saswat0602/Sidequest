import { describe, expect, it } from 'vitest';
import {
	computeMaxPlausibleMeters,
	computeMinTorqueRunMs,
	computeTorqueStars
} from '#lib/games/torque-trials/game/rules.js';
import { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { getTorqueStage } from '#lib/games/torque-trials/game/stages.js';
import { FIXED_DT } from '#lib/platform/loop.js';

describe('TorqueTrialsSimulation 240Hz suspension, props, flips & rules', () => {
	it('produces deterministic results across identical inputs', () => {
		const run = () => {
			const sim = new TorqueTrialsSimulation(getTorqueStage(0));
			sim.loadStage(getTorqueStage(0), 'campaign', 'buggy_mk1', null, 'playing');
			for (let i = 0; i < 180; i += 1) {
				sim.step({ gas: i < 140, brake: i >= 150 }, FIXED_DT);
			}
			return sim.getSnapshot();
		};
		expect(run()).toEqual(run());
	});

	it('survives a 6m vertical free-fall onto flat ground without spring blowup or tunneling', () => {
		const sim = new TorqueTrialsSimulation(getTorqueStage(0));
		sim.loadStage(getTorqueStage(0), 'campaign', 'buggy_mk1', null, 'playing');
		sim.chassis.y = 60; // high drop above y=420 terrain
		sim.chassis.vy = 0;
		for (let i = 0; i < 120; i += 1) {
			sim.step({ gas: false, brake: false }, FIXED_DT);
		}
		expect(Number.isFinite(sim.chassis.y)).toBe(true);
		expect(sim.chassis.y).toBeLessThan(430);
		expect(sim.phase).toBe('playing');
	});

	it('breaks timber bridge planks after breakDelaySec and clears cleanly on restart', () => {
		const stage2 = getTorqueStage(1);
		const sim = new TorqueTrialsSimulation(stage2);
		sim.loadStage(stage2, 'campaign', 'buggy_mk1', null, 'playing');
		// Park directly over plank 0
		sim.chassis.x = 720;
		sim.chassis.y = 330;
		let snapped = false;
		for (let i = 0; i < 120; i += 1) {
			const ev = sim.step({ gas: false, brake: false }, FIXED_DT);
			if (ev.bridgeSnap) snapped = true;
		}
		expect(snapped).toBe(true);
		// Full reload restores all planks intact with zero carried velocity
		sim.loadStage(stage2, 'campaign', 'buggy_mk1', null, 'playing');
		expect(sim.planks.every((p) => !p.broken)).toBe(true);
		expect(sim.chassis.vx).toBe(0);
	});

	it('computes 3-star ratings and anti-cheat distance/duration bounds cleanly', () => {
		expect(computeTorqueStars(11.0, 18, 12.5, false, 0)).toBe(3);
		expect(computeTorqueStars(16.0, 18, 12.5, false, 1)).toBe(3);
		expect(computeTorqueStars(16.0, 18, 12.5, true, 0)).toBe(2);
		expect(computeTorqueStars(25.0, 18, 12.5, true, 0)).toBe(1);
		expect(computeMinTorqueRunMs(0, 'campaign')).toBe(3000);
		expect(computeMaxPlausibleMeters(10_000)).toBeGreaterThan(200);
	});
});
