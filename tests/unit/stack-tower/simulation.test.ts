import { describe, expect, it } from 'vitest';
import {
	BASE_SLAB_SIZE,
	FEVER_STREAK,
	REGROW_AMOUNT,
	REGROW_STREAK,
	RUSH_DURATION_SEC
} from '#lib/games/stack-tower/game/constants.js';
import { StackTowerSimulation } from '#lib/games/stack-tower/game/simulation.js';

describe('StackTowerSimulation', () => {
	it('snaps perfect drops, increments combo, triggers Fever at 8+, and crosses best line', () => {
		const sim = new StackTowerSimulation();
		sim.reset('classic', 'dawn', 3, 'playing');

		let feverSeen = false;
		let passedBestSeen = false;
		let milestoneSeen = false;
		for (let i = 1; i <= 10; i += 1) {
			sim.current.x = 0;
			sim.current.z = 0;
			const ev = sim.drop();
			expect(ev.placed).toBe(true);
			expect(ev.perfect).toBe(true);
			expect(ev.combo).toBe(i);
			if (ev.enteredFever) feverSeen = true;
			if (ev.passedBest) passedBestSeen = true;
			if (ev.milestone10) milestoneSeen = true;
			expect(i < FEVER_STREAK ? !sim.feverActive : sim.feverActive).toBe(true);
		}
		expect(feverSeen).toBe(true);
		expect(passedBestSeen).toBe(true);
		expect(milestoneSeen).toBe(true);
		expect(sim.height).toBe(10);
		expect(sim.maxCombo).toBe(10);
		expect(sim.score).toBeGreaterThan(1000);
	});

	it('slices positive and negative overhangs accurately and regrows after 3+ perfects', () => {
		const sim = new StackTowerSimulation();
		sim.reset('classic', 'harbor', 0, 'playing');

		// Shift X by +0.6 (slices 0.6 off right side -> width = 2.4)
		sim.current.x = 0.6;
		const sliceEv = sim.drop();
		expect(sliceEv.placed).toBe(true);
		expect(sliceEv.perfect).toBe(false);
		expect(sim.stack[1].w).toBeCloseTo(BASE_SLAB_SIZE - 0.6, 5);
		expect(sim.stack[1].x).toBeCloseTo(0.3, 5);
		expect(sim.debrisPool.some((d) => d.active)).toBe(true);

		// Chain 3 perfect drops to trigger regrow on active axis (z or x)
		let expandedSeen = false;
		for (let i = 0; i < REGROW_STREAK + 1; i += 1) {
			const top = sim.stack[sim.stack.length - 1];
			sim.current.x = top.x;
			sim.current.z = top.z;
			const ev = sim.drop();
			if (ev.expanded) expandedSeen = true;
		}
		expect(expandedSeen).toBe(true);
		expect(sim.stack[sim.stack.length - 1].w).toBeCloseTo(BASE_SLAB_SIZE - 0.6 + REGROW_AMOUNT, 5);
	});

	it('ends cleanly on complete miss and emits dangerThin when width drops below 25%', () => {
		const sim = new StackTowerSimulation();
		sim.reset('classic', 'amber', 0, 'playing');

		// Trim sharply along X -> 0.5 remaining (< 25% of 3.0)
		sim.current.x = 2.5;
		const thinEv = sim.drop();
		expect(thinEv.placed).toBe(true);
		expect(thinEv.dangerThin).toBe(true);

		// Miss completely on Z axis
		sim.current.z = 3.5;
		const missEv = sim.drop();
		expect(missEv.missed).toBe(true);
		expect(sim.phase).toBe('game_over');
	});

	it('expires cleanly at 60 seconds in Rush mode', () => {
		const sim = new StackTowerSimulation();
		sim.reset('rush', 'nocturne', 0, 'playing');

		let expired = false;
		for (let t = 0; t < (RUSH_DURATION_SEC + 1) * 60; t += 1) {
			if (sim.step(1 / 60)) {
				expired = true;
				break;
			}
		}
		expect(expired).toBe(true);
		expect(sim.rushExpired).toBe(true);
		expect(sim.phase).toBe('game_over');
		expect(sim.rushTimeLeftSec).toBe(0);
	});
});
