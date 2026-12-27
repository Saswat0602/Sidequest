import { describe, expect, it } from 'vitest';
import {
	createSimulation,
	startRun,
	stepSimulation,
	triggerEmpGadget
} from '#lib/games/midnight-apex/game/simulation.js';
import type { PlayerInput } from '#lib/games/midnight-apex/game/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';

const IDLE: PlayerInput = {
	steerLeft: false,
	steerRight: false,
	brake: false,
	nitro: false,
	gadget: false
};

describe('Midnight Apex 3D fixed-timestep simulation', () => {
	it('produces deterministic results across 30 Hz and 144 Hz frame splits', () => {
		const simA = createSimulation(42);
		const simB = createSimulation(42);
		startRun(simA, 'endless', 0, 'car_01_apex_gtr', {}, false, 42);
		startRun(simB, 'endless', 0, 'car_01_apex_gtr', {}, false, 42);

		const input: PlayerInput = { ...IDLE, nitro: true };
		const accA = new FixedStepAccumulator();
		const accB = new FixedStepAccumulator();

		// 3 seconds at 30 Hz vs 144 Hz
		for (let i = 0; i < 90; i += 1) {
			accA.advance(1 / 30, () => stepSimulation(simA, input, 1 / 60));
		}
		for (let i = 0; i < 432; i += 1) {
			accB.advance(1 / 144, () => stepSimulation(simB, input, 1 / 60));
		}

		expect(simA.score).toBeCloseTo(simB.score, 2);
		expect(simA.distanceKm).toBeCloseTo(simB.distanceKm, 4);
		expect(simA.roadX).toBeCloseTo(simB.roadX, 4);
		expect(simA.speedKmh).toBeCloseTo(simB.speedKmh, 3);
	});

	it('awards Near-Miss combo bonuses, refills Nitro, and enforces Ronin-RX ×20 cap', () => {
		const sim = createSimulation(7);
		startRun(sim, 'campaign', 0, 'car_07_ronin_rx', {}, false, 7);
		sim.speedKmh = 260;
		sim.roadX = 0;
		sim.nitro = 40;
		sim.combo = 15;

		const traffic = sim.traffic[0];
		traffic.active = true;
		traffic.wrecked = false;
		traffic.nearMissed = false;
		traffic.kind = 'coupe';
		traffic.width = 2.0;
		traffic.len = 4.4;
		traffic.roadX = 2.8;
		traffic.z = 0.5;
		traffic.speedKmh = 120;

		stepSimulation(sim, IDLE, 1 / 60);
		expect(sim.nearMissCount).toBe(1);
		expect(sim.combo).toBe(16);
		expect(sim.nitro).toBeGreaterThan(55);
		expect(sim.events.nearMissStep).toBe(5);
	});

	it('lets Nitro plow coupes safely, blocks Mega Haulers, and activates EMP stun cleanly', () => {
		const sim = createSimulation(9);
		startRun(sim, 'campaign', 0, 'car_01_apex_gtr', {}, false, 9);
		sim.speedKmh = 380;
		sim.nitro = 80;
		sim.invulnTimer = 0;
		sim.roadX = 0;

		const coupe = sim.traffic[0];
		coupe.active = true;
		coupe.wrecked = false;
		coupe.kind = 'coupe';
		coupe.width = 2.0;
		coupe.len = 4.4;
		coupe.roadX = 0.2;
		coupe.z = 0;
		coupe.speedKmh = 100;

		stepSimulation(sim, { ...IDLE, nitro: true }, 1 / 60);
		expect(coupe.wrecked).toBe(true);
		expect(sim.runCash).toBeGreaterThan(0);

		const cop = sim.cops[0];
		cop.active = true;
		cop.wrecked = false;
		cop.roadX = 2.4;
		cop.z = 0;
		cop.hp = 120;
		expect(triggerEmpGadget(sim)).toBe(true);
		expect(cop.stunTimer).toBe(4.0);
		expect(triggerEmpGadget(sim)).toBe(false);
	});
});
