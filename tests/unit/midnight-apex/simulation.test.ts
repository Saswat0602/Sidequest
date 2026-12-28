import { describe, expect, it } from 'vitest';
import { computeRoadHalfLimit } from '#lib/games/midnight-apex/game/constants.js';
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

describe('Midnight Apex 3D fixed-timestep, crash, sideline & F1 physics', () => {
	it('produces deterministic results across 30 Hz and 144 Hz frame splits', () => {
		const simA = createSimulation(42);
		const simB = createSimulation(42);
		startRun(simA, 'endless', 0, 'nissan_gtr_r35', {}, false, 42);
		startRun(simB, 'endless', 0, 'nissan_gtr_r35', {}, false, 42);

		const input: PlayerInput = { ...IDLE, nitro: true };
		const accA = new FixedStepAccumulator();
		const accB = new FixedStepAccumulator();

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

	it('awards Near-Miss combo bonuses, refills Nitro, and enforces Supra x16 cap', () => {
		const sim = createSimulation(7);
		startRun(sim, 'campaign', 0, 'toyota_supra_mk4', {}, false, 7);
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

	it('distinguishes glancing sideswipes from direct hauler impacts without teleporting off-road', () => {
		const glance = createSimulation(11);
		startRun(glance, 'campaign', 0, 'nissan_gtr_r35', {}, false, 11);
		glance.invulnTimer = 0;
		glance.speedKmh = 300;
		glance.roadX = 0;
		const gCar = glance.traffic[0];
		gCar.active = true;
		gCar.wrecked = false;
		gCar.kind = 'coupe';
		gCar.width = 2.0;
		gCar.len = 4.4;
		gCar.roadX = 1.65;
		gCar.z = 0;
		gCar.speedKmh = 140;
		stepSimulation(glance, IDLE, 1 / 60);

		const direct = createSimulation(11);
		startRun(direct, 'campaign', 0, 'nissan_gtr_r35', {}, false, 11);
		direct.invulnTimer = 0;
		direct.speedKmh = 300;
		direct.roadX = 0;
		const dHauler = direct.traffic[0];
		dHauler.active = true;
		dHauler.wrecked = false;
		dHauler.kind = 'hauler';
		dHauler.width = 2.36;
		dHauler.len = 8.4;
		dHauler.roadX = 0.1;
		dHauler.z = 0;
		dHauler.speedKmh = 100;
		stepSimulation(direct, IDLE, 1 / 60);

		expect(gCar.wrecked).toBe(false);
		expect(gCar.vx).toBeGreaterThan(0);
		expect(glance.vx).toBeLessThan(0);
		expect(glance.speedKmh).toBeGreaterThan(direct.speedKmh);
		expect(glance.hull).toBeGreaterThan(direct.hull);
		expect(dHauler.wrecked).toBe(true);
		expect(direct.yawKick).not.toBe(0);
		expect(direct.pitch).toBeGreaterThan(0);
		expect(Math.abs(direct.roadX)).toBeLessThanOrEqual(
			computeRoadHalfLimit(direct.stats.carHalfWidth)
		);
	});

	it('applies restitution bounce, cooldown, and damage only on hard sideline wall slams', () => {
		const brush = createSimulation(19);
		startRun(brush, 'campaign', 0, 'nissan_gtr_r35', {}, false, 19);
		const wallLimit = computeRoadHalfLimit(brush.stats.carHalfWidth);
		brush.invulnTimer = 0;
		brush.roadX = wallLimit + 0.05;
		brush.vx = 4.0;
		stepSimulation(brush, IDLE, 1 / 60);
		expect(brush.roadX).toBeCloseTo(wallLimit, 4);
		expect(brush.vx).toBeLessThan(0);
		expect(brush.hull).toBe(brush.maxHull);

		const slam = createSimulation(19);
		startRun(slam, 'campaign', 0, 'nissan_gtr_r35', {}, false, 19);
		slam.invulnTimer = 0;
		slam.roadX = wallLimit + 0.2;
		slam.vx = 20.0;
		slam.speedKmh = 280;
		stepSimulation(slam, IDLE, 1 / 60);
		expect(slam.roadX).toBeCloseTo(wallLimit, 4);
		expect(slam.vx).toBeLessThan(-5);
		expect(slam.hull).toBeLessThan(slam.maxHull);
		expect(slam.wallScrapeCd).toBeGreaterThan(0.2);
		expect(slam.yawKick).toBeLessThan(0);
	});

	it('supports cop wall-slam takedown, anti-pin separation, EMP stun, and Nitro coupe plowing', () => {
		const sim = createSimulation(9);
		startRun(sim, 'campaign', 0, 'dodge_charger', {}, false, 9);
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

		// Pin cop against the right barrier while slamming -> triggers wall-slam KO bonus
		const copWallLimit = computeRoadHalfLimit(1.1);
		const cop = sim.cops[0];
		cop.active = true;
		cop.wrecked = false;
		cop.hp = 100;
		cop.z = 0;
		cop.roadX = copWallLimit - 0.1;
		cop.ramCd = 0;
		sim.roadX = copWallLimit - 1.5;
		sim.vx = 18;
		stepSimulation(sim, { ...IDLE, nitro: true }, 1 / 60);
		expect(cop.wrecked).toBe(true);
		expect(sim.takedowns).toBe(1);

		// EMP stuns surviving cop and enforces cooldown
		const cop2 = sim.cops[1];
		cop2.active = true;
		cop2.wrecked = false;
		cop2.roadX = -2;
		cop2.z = 0;
		cop2.hp = 120;
		expect(triggerEmpGadget(sim)).toBe(true);
		expect(cop2.stunTimer).toBe(4.0);
		expect(triggerEmpGadget(sim)).toBe(false);
	});

	it('delivers authentic F1 downforce, minimal roll, DRS 535 km/h speed, and chopper mine jamming', () => {
		const f1 = createSimulation(55);
		startRun(f1, 'campaign', 4, 'f1_mercedes_w15', {}, false, 55);
		f1.heat = 5;
		f1.chopper.active = true;
		f1.chopper.dropTimer = 0.01;
		f1.nitro = 100;
		f1.speedKmh = 520;
		f1.roadX = -5;

		for (let i = 0; i < 16; i += 1) {
			stepSimulation(f1, { ...IDLE, nitro: true, steerRight: true }, 1 / 60);
		}
		expect(f1.stats.lateralGripMult).toBeCloseTo(2.2, 2);
		expect(Math.abs(f1.tilt)).toBeLessThanOrEqual(0.03);
		expect(f1.topSpeedKmh).toBeGreaterThanOrEqual(525);
		expect(f1.hazards.some((h) => h.active && h.kind === 'emp_mine')).toBe(false);
	});
});
