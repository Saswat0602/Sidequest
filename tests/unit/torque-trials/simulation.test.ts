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
		const br = stage2.bridges[0];
		const sim = new TorqueTrialsSimulation(stage2);
		sim.loadStage(stage2, 'campaign', 'buggy_mk1', null, 'playing');
		if (br) {
			sim.chassis.x = br.startX + 40;
			sim.chassis.y = br.y - 70;
		} else {
			const bridgeStage = {
				...stage2,
				bridges: [
					{ id: 'br_t', startX: 680, endX: 1160, y: 400, plankCount: 6, breakDelaySec: 0.6 }
				],
				terrain: [
					{ x: 0, y: 400 },
					{ x: 680, y: 400 },
					{ x: 680, y: 760 },
					{ x: 1160, y: 760 },
					{ x: 1160, y: 400 },
					{ x: 1600, y: 400 }
				]
			};
			sim.loadStage(bridgeStage, 'campaign', 'buggy_mk1', null, 'playing');
			sim.chassis.x = 720;
			sim.chassis.y = 330;
		}
		let snapped = false;
		for (let i = 0; i < 120; i += 1) {
			const ev = sim.step({ gas: false, brake: false }, FIXED_DT);
			if (ev.bridgeSnap) snapped = true;
		}
		expect(snapped).toBe(true);
		sim.loadStage(sim.stage, 'campaign', 'buggy_mk1', null, 'playing');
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

	it('accelerates briskly past 560 px/s, collects coins, drains fuel, reverses & streams Endless', async () => {
		const { buildEndlessTorqueStage } = await import('#lib/games/torque-trials/game/stages.js');
		const s1 = new TorqueTrialsSimulation(getTorqueStage(0));
		s1.loadStage(getTorqueStage(0), 'campaign', 'buggy_mk1', null, 'playing');
		let maxVx = 0;
		for (let i = 0; i < 60 * 18; i += 1) {
			const normA = Math.atan2(Math.sin(s1.chassis.angle), Math.cos(s1.chassis.angle));
			// Realistic Hill Climb pedal balance so the test doesn't blind-flip off big crests
			const gas = normA > -0.65;
			const brake = normA < -0.75;
			s1.step({ gas, brake }, FIXED_DT);
			if (s1.chassis.vx > maxVx) maxVx = s1.chassis.vx;
			if (s1.phase !== 'playing') break;
		}
		expect(maxVx).toBeGreaterThan(560);
		expect(s1.maxMeters).toBeGreaterThan(150);
		expect(s1.stunts.getTotalCoins()).toBeGreaterThan(0);

		// Endless streams past 2,500 m with bounded terrain & biome rotation
		const endless = buildEndlessTorqueStage(12345);
		const sEnd = new TorqueTrialsSimulation(endless);
		sEnd.loadStage(endless, 'endless', 'buggy_mk1', null, 'playing');
		const seenBiomes = new Set<string>([sEnd.activeBiome]);
		for (let m = 50; m <= 2_600; m += 100) {
			sEnd.chassis.x = 140 + m * 24;
			sEnd.chassis.y = 320;
			sEnd.chassis.vx = 180;
			sEnd.fuel = 80;
			sEnd.step({ gas: false, brake: false }, FIXED_DT);
			seenBiomes.add(sEnd.activeBiome);
		}
		expect(seenBiomes.size).toBeGreaterThanOrEqual(4);
		expect(sEnd.activeTerrain.length).toBeLessThan(260);
		expect(sEnd.pickups.length).toBeLessThan(180);

		const sRev = new TorqueTrialsSimulation(getTorqueStage(0));
		sRev.loadStage(getTorqueStage(0), 'campaign', 'buggy_mk1', null, 'playing');
		sRev.chassis.x = 400;
		for (let i = 0; i < 60; i += 1) sRev.step({ gas: false, brake: true }, FIXED_DT);
		expect(sRev.chassis.vx).toBeLessThan(-100);
	});

	it('handles fuel drain, Out-of-Fuel rescue & fail, Shield save, Turbo free burn, and zero NaN', () => {
		const base = getTorqueStage(0);
		const fueledStage = {
			...base,
			pickups: [
				{ kind: 'coin_25' as const, x: 260, y: 380 },
				{ kind: 'turbo' as const, x: 340, y: 380 },
				{ kind: 'shield' as const, x: 420, y: 380 },
				{ kind: 'fuel_can' as const, x: 1_500, y: 380 }
			]
		};
		const sim = new TorqueTrialsSimulation(fueledStage);
		sim.loadStage(fueledStage, 'campaign', 'buggy_mk1', null, 'playing');
		sim.fuel = 1;
		sim.step({ gas: true, brake: false }, FIXED_DT);
		expect(sim.fuel).toBeLessThan(1);

		// Empty fuel without momentum counts down 5.0 s before transitioning to out_of_fuel
		sim.fuel = 0;
		sim.chassis.vx = 0;
		sim.chassis.vy = 0;
		for (let i = 0; i < 60; i += 1) {
			sim.step({ gas: true, brake: false }, FIXED_DT);
		}
		expect(sim.phase).toBe('playing');
		expect(sim.getSnapshot().outOfFuelCountdownSec).not.toBeNull();
		for (let i = 0; i < 280; i += 1) {
			sim.step({ gas: true, brake: false }, FIXED_DT);
			if (sim.phase !== 'playing') break;
		}
		expect(sim.phase).toBe('out_of_fuel');

		// Turbo burns zero fuel and boosts speed; Shield saves a roof impact upright
		const isolatedStage = {
			...base,
			pickups: [{ kind: 'coin_25' as const, x: 1_800, y: 380 }]
		};
		sim.loadStage(isolatedStage, 'campaign', 'buggy_mk1', null, 'playing');
		sim.powerups.turbo = 4.0;
		sim.fuel = 55;
		for (let i = 0; i < 60; i += 1) {
			sim.step({ gas: false, brake: false }, FIXED_DT);
		}
		expect(sim.fuel).toBeCloseTo(55, 2);
		expect(sim.powerups.turbo).toBeLessThan(3.1);
		expect(Number.isFinite(sim.chassis.x)).toBe(true);
		expect(Number.isFinite(sim.chassis.y)).toBe(true);

		sim.powerups.shield = 8.0;
		sim.chassis.angle = Math.PI;
		sim.chassis.y = 408;
		const ev = sim.step({ gas: false, brake: false }, FIXED_DT);
		expect(ev.shieldSaved).toBe(true);
		expect(sim.powerups.shield).toBe(0);
		expect(sim.phase).toBe('playing');

		// Fuel coasting rescue onto a Fuel Can restores tank and throttle
		const rescueStage = {
			...base,
			pickups: [{ kind: 'fuel_can' as const, x: 420, y: 360 }]
		};
		sim.loadStage(rescueStage, 'campaign', 'buggy_mk1', null, 'playing');
		sim.fuel = 0;
		sim.chassis.x = 415;
		sim.chassis.y = 360;
		const evRescue = sim.step({ gas: false, brake: false }, FIXED_DT);
		expect(evRescue.fuelRefilled).toBe(true);
		expect(sim.fuel).toBe(100);
		expect(sim.phase).toBe('playing');

		// Releasing all keys decelerates briskly even when Turbo is active (no auto-gas runaway)
		sim.loadStage(isolatedStage, 'campaign', 'buggy_mk1', null, 'playing');
		sim.powerups.turbo = 4.0;
		sim.chassis.vx = 520;
		for (let i = 0; i < 60; i += 1) {
			sim.step({ gas: false, brake: false }, FIXED_DT);
		}
		expect(sim.chassis.vx).toBeLessThan(260);
	});

	it('applies quadratic aero drag, speed downforce, and 4WD vs RWD torque split', async () => {
		const { VEHICLE_PROFILES } = await import('#lib/games/torque-trials/game/vehicles.js');
		const base = getTorqueStage(0);
		const flat = {
			...base,
			terrain: [
				{ x: 0, y: 400 },
				{ x: 5_000, y: 400 }
			],
			bridges: [],
			seesaws: [],
			props: [],
			pickups: []
		};
		const simFast = new TorqueTrialsSimulation(flat);
		const simSlow = new TorqueTrialsSimulation(flat);
		simFast.loadStage(flat, 'campaign', 'buggy_mk1', null, 'playing');
		simSlow.loadStage(flat, 'campaign', 'buggy_mk1', null, 'playing');
		simFast.chassis.y = 100;
		simFast.chassis.vx = 900;
		simSlow.chassis.y = 100;
		simSlow.chassis.vx = 300;
		for (let i = 0; i < 30; i += 1) {
			simFast.step({ gas: false, brake: false }, FIXED_DT);
			simSlow.step({ gas: false, brake: false }, FIXED_DT);
		}
		expect(900 - simFast.chassis.vx).toBeGreaterThan((300 - simSlow.chassis.vx) * 2);

		// Downforce presses vehicle more firmly at high speed on flat road
		const simNoDf = new TorqueTrialsSimulation(flat);
		const simHiDf = new TorqueTrialsSimulation(flat);
		simNoDf.loadStage(flat, 'campaign', 'buggy_mk1', null, 'playing');
		simHiDf.loadStage(flat, 'campaign', 'apex_rally', null, 'playing');
		simNoDf.chassis.vx = 700;
		simHiDf.chassis.vx = 700;
		simNoDf.step({ gas: false, brake: false }, FIXED_DT);
		simHiDf.step({ gas: false, brake: false }, FIXED_DT);
		expect(simHiDf.chassis.vy).toBeGreaterThan(simNoDf.chassis.vy);

		// RWD keeps front split at 0.0, AWD routes torque to front axle
		expect(VEHICLE_PROFILES.buggy_mk1.driveSplitFront).toBe(0);
		expect(VEHICLE_PROFILES.crawler_titan.driveSplitFront).toBe(0.5);
	});

	it('supports 1-hit Rollcage shatter save and airborne Glider Wings lift', () => {
		const base = getTorqueStage(0);
		const flat = {
			...base,
			terrain: [
				{ x: 0, y: 400 },
				{ x: 5_000, y: 400 }
			],
			bridges: [],
			seesaws: [],
			props: [],
			pickups: []
		};
		const sim = new TorqueTrialsSimulation(flat);
		sim.loadStage(flat, 'campaign', 'buggy_mk1', null, 'playing');
		sim.rollcageActive = true;
		sim.chassis.angle = Math.PI;
		sim.chassis.y = 398;
		const ev = sim.step({ gas: false, brake: false }, FIXED_DT);
		expect(ev.rollcageShattered).toBe(true);
		expect(sim.rollcageActive).toBe(false);
		expect(sim.phase).toBe('playing');

		// Glider Wings reduce downward fall speed when holding Gas + Brake airborne
		const simNoWings = new TorqueTrialsSimulation(flat);
		const simWings = new TorqueTrialsSimulation(flat);
		simNoWings.loadStage(flat, 'campaign', 'buggy_mk1', null, 'playing');
		simWings.loadStage(flat, 'campaign', 'buggy_mk1', null, 'playing');
		simWings.wingsEquipped = true;
		simNoWings.chassis.y = 100;
		simWings.chassis.y = 100;
		for (let i = 0; i < 20; i += 1) {
			simNoWings.step({ gas: true, brake: true }, FIXED_DT);
			simWings.step({ gas: true, brake: true }, FIXED_DT);
		}
		expect(simWings.chassis.vy).toBeLessThan(simNoWings.chassis.vy);
		expect(simWings.wingsDeployed).toBe(true);
	});

	it('handles lava hazard save, cave ceiling collision, and 1.6s slow-mo game_over_transition', () => {
		const base = getTorqueStage(0);
		const hazStage = {
			...base,
			terrain: [
				{ x: 0, y: 400 },
				{ x: 5_000, y: 400 }
			],
			ceiling: [
				{ x: 0, y: 200 },
				{ x: 5_000, y: 200 }
			],
			bridges: [],
			seesaws: [],
			props: [{ type: 'lava' as const, x: 300, y: 400 }],
			pickups: []
		};
		const sim = new TorqueTrialsSimulation(hazStage);
		sim.loadStage(hazStage, 'campaign', 'buggy_mk1', null, 'playing');
		sim.enableGameOverTransition = true;
		sim.chassis.x = 300;
		sim.chassis.y = 390;
		sim.step({ gas: false, brake: false }, FIXED_DT);
		expect(sim.phase).toBe('game_over_transition');
		expect(sim.pendingEndPhase).toBe('crashed');
		sim.skipGameOverTransition();
		expect(sim.phase).toBe('crashed');

		// Ceiling collision is absorbed once by Rollcage
		sim.loadStage(hazStage, 'campaign', 'buggy_mk1', null, 'playing');
		sim.rollcageActive = true;
		sim.chassis.x = 600;
		sim.chassis.y = 225;
		const ev = sim.step({ gas: false, brake: false }, FIXED_DT);
		expect(ev.rollcageShattered).toBe(true);
		expect(sim.phase).toBe('playing');
	});
});
