import { describe, expect, it } from 'vitest';
import {
	applyRunPerk,
	createSimulation,
	startRun,
	stepSimulation
} from '#lib/games/midnight-apex/game/simulation.js';
import type { PlayerInput } from '#lib/games/midnight-apex/game/types.js';

const BOOST: PlayerInput = {
	steerLeft: false,
	steerRight: false,
	brake: false,
	nitro: true,
	gadget: false
};

describe('Midnight Apex 3D Boss Rivals, Stage Clear & Perk Draft', () => {
	it('triggers Apex King 2-phase transition on burst damage and unlocks Omega Apex-01 on clear', () => {
		const sim = createSimulation(99);
		startRun(sim, 'campaign', 5, 'car_06_interceptor_x', { card_ram_bumper: 5 }, false, 99);
		sim.distanceKm = sim.targetKm * 0.74;
		sim.invulnTimer = 0;
		sim.nitro = 100;

		stepSimulation(sim, BOOST, 1 / 60);
		expect(sim.boss.active).toBe(true);
		expect(sim.boss.name).toBe('APEX KING');
		expect(sim.boss.phase).toBe(1);

		// Heavy burst ram drops HP past 50% -> enters Phase 2 cleanly without skipping transition
		sim.boss.z = -1;
		sim.boss.roadX = sim.roadX;
		sim.boss.ramCd = 0;
		sim.boss.hp = 350;
		stepSimulation(sim, BOOST, 1 / 60);
		expect(sim.boss.phase).toBe(2);
		expect(sim.boss.phaseTransitionTimer).toBeGreaterThan(0);

		// Clear transition, finish Boss HP, then cross targetKm
		sim.boss.phaseTransitionTimer = 0;
		sim.boss.ramCd = 0;
		sim.boss.hp = 40;
		sim.boss.z = -1;
		sim.boss.roadX = sim.roadX;
		stepSimulation(sim, BOOST, 1 / 60);
		expect(sim.boss.defeated).toBe(true);

		sim.distanceKm = sim.targetKm + 0.05;
		stepSimulation(sim, BOOST, 1 / 60);
		expect(sim.screen).toBe('victory');
		expect(sim.unlockedBossCar).toBe(true);
	});

	it('opens 3-card unique Run Perk Draft after clearing Stage 1 and applies perks cleanly', () => {
		const sim = createSimulation(123);
		startRun(sim, 'campaign', 0, 'car_01_apex_gtr', {}, false, 123);
		sim.nearMissCount = 5;
		sim.distanceKm = sim.targetKm + 0.02;
		stepSimulation(sim, BOOST, 1 / 60);

		expect(sim.screen).toBe('perk-draft');
		expect(sim.lastRank).toBe('S');
		expect(sim.perkChoices).toHaveLength(3);
		expect(new Set(sim.perkChoices).size).toBe(3);

		const beforeHull = sim.maxHull;
		applyRunPerk(sim, 'perk_armor_patch');
		expect(sim.maxHull).toBe(beforeHull + 45);
		expect(sim.activePerkIds).toContain('perk_armor_patch');
	});
});
