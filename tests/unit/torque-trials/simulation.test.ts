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

	it('accelerates briskly on road, powers through mud, reverses, and finishes Stage 1 & 2 cleanly', () => {
		const s1 = new TorqueTrialsSimulation(getTorqueStage(0));
		s1.loadStage(getTorqueStage(0), 'campaign', 'buggy_mk1', null, 'playing');
		let maxVx = 0;
		for (let i = 0; i < 60 * 18; i += 1) {
			s1.step({ gas: true, brake: false }, FIXED_DT);
			if (s1.chassis.vx > maxVx) maxVx = s1.chassis.vx;
			if (s1.phase !== 'playing') break;
		}
		expect(maxVx).toBeGreaterThan(300);
		expect(s1.phase).toBe('finished');
		expect(s1.elapsedSec).toBeLessThan(getTorqueStage(0).parTimeSec);

		const s2 = new TorqueTrialsSimulation(getTorqueStage(1));
		s2.loadStage(getTorqueStage(1), 'campaign', 'buggy_mk1', null, 'playing');
		let snaps = 0;
		for (let i = 0; i < 60 * 22; i += 1) {
			const ev = s2.step({ gas: true, brake: false }, FIXED_DT);
			if (ev.bridgeSnap) snaps += 1;
			if (s2.phase !== 'playing') break;
		}
		expect(s2.phase).toBe('finished');
		expect(snaps).toBeGreaterThan(0);

		const s4 = new TorqueTrialsSimulation(getTorqueStage(3));
		s4.loadStage(getTorqueStage(3), 'campaign', 'buggy_mk1', null, 'playing');
		for (let i = 0; i < 60 * 25; i += 1) {
			s4.step({ gas: true, brake: false }, FIXED_DT);
			if (s4.phase !== 'playing') break;
		}
		expect(s4.phase).toBe('finished');

		const sRev = new TorqueTrialsSimulation(getTorqueStage(0));
		sRev.loadStage(getTorqueStage(0), 'campaign', 'buggy_mk1', null, 'playing');
		sRev.chassis.x = 400;
		for (let i = 0; i < 60; i += 1) sRev.step({ gas: false, brake: true }, FIXED_DT);
		expect(sRev.chassis.vx).toBeLessThan(-100);
	});
});
