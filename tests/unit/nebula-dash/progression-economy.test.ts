import { describe, expect, it } from 'vitest';
import {
	computePilotRunReward,
	computePowerupScaling,
	createZeroPermUpgrades,
	getPermUpgradeCost,
	PERM_UPGRADE_ORDER,
	PERM_UPGRADES
} from '#lib/games/nebula-dash/game/armory-catalog.js';
import { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import {
	FLEET_SHIP_ORDER,
	FLEET_SHIPS,
	getFleetReplayIndex,
	resolveCanonicalShipId
} from '#lib/games/nebula-dash/game/fleet-catalog.js';

describe('nebula-dash 8-ship fleet and Armory economy catalog', () => {
	it('escalates unlock levels and prices monotonically with only MK-I Viper free at Lv.1', () => {
		let prevLvl = 0;
		let prevCost = -1;
		const seenIndices = new Set<number>();
		for (const id of FLEET_SHIP_ORDER) {
			const spec = FLEET_SHIPS[id];
			expect(spec.minLevel).toBeGreaterThanOrEqual(prevLvl);
			expect(spec.coinCost).toBeGreaterThan(prevCost);
			expect(seenIndices.has(spec.replayIndex)).toBe(false);
			seenIndices.add(spec.replayIndex);
			prevLvl = spec.minLevel;
			prevCost = spec.coinCost;
		}
		expect(FLEET_SHIPS.mk1_viper.minLevel).toBe(1);
		expect(FLEET_SHIPS.mk1_viper.coinCost).toBe(0);
		expect(seenIndices.size).toBe(8);
	});

	it('preserves legacy ship aliases and append-only replay indices 0..2', () => {
		expect(resolveCanonicalShipId('valkyrie')).toBe('mk1_viper');
		expect(resolveCanonicalShipId('titan')).toBe('mk5_aegis');
		expect(resolveCanonicalShipId('spectre')).toBe('mk4_phantom');
		expect(resolveCanonicalShipId('unknown')).toBe('mk1_viper');
		expect(getFleetReplayIndex('valkyrie')).toBe(0);
		expect(getFleetReplayIndex('titan')).toBe(1);
		expect(getFleetReplayIndex('spectre')).toBe(2);
	});

	it('scales power-up tiers and Armory costs cleanly across levels 1..30', () => {
		const t1 = computePowerupScaling(1);
		const t5 = computePowerupScaling(25);
		expect(t1.tier).toBe(1);
		expect(t5.tier).toBe(5);
		expect(t5.durationMult).toBeGreaterThan(t1.durationMult);
		expect(t5.potencyMult).toBeGreaterThan(t1.potencyMult);
		expect(t5.healFraction).toBeGreaterThan(t1.healFraction);

		for (const id of PERM_UPGRADE_ORDER) {
			expect(PERM_UPGRADES[id].maxRank).toBe(5);
			expect(getPermUpgradeCost(id, 4)).toBeGreaterThan(getPermUpgradeCost(id, 0));
		}
	});

	it('pays balanced early-run XP and Credits including Star Credit Crystals and level milestones', () => {
		const reward = computePilotRunReward({
			difficulty: 'ace',
			score: 12_000,
			sectorReached: 2,
			kills: 45,
			bossesDefeated: 1,
			victory: false,
			bossRush: false,
			starCrystalsCollected: 3,
			currentXp: 0,
			creditMagnetRank: 1
		});
		expect(reward.xpDelta).toBeGreaterThan(180);
		expect(reward.coinsDelta).toBeGreaterThan(250);
		expect(reward.milestones).toContain('Pilot Lv.2');
		expect(reward.milestones).toContain('Falcon unlocked to buy');
	});

	it('normalizes Daily Op runs to stock valkyrie / mk1_viper / single-bay loadout regardless of equipped fleet', () => {
		const sim = new NebulaSimulation();
		sim.startRun('ace', 'spectre', 20261225, true, false, {
			pilotLevel: 20,
			permUpgrades: {
				cannons: 5,
				optics: 5,
				shield_matrix: 5,
				hull_plating: 5,
				afterburner: 5,
				capacitor: 5,
				credit_magnet: 5
			},
			loadout: ['mk8_valkyrie', 'mk6_seraphim', 'mk4_phantom'],
			startFleetShip: 'mk8_valkyrie'
		});

		expect(sim.dailyMode).toBe(true);
		expect(sim.bossRush).toBe(false);
		expect(sim.startShip).toBe('valkyrie');
		expect(sim.player.shipId).toBe('valkyrie');
		expect(sim.economy.activeFleetShip).toBe('mk1_viper');
		expect(sim.economy.loadout).toEqual(['mk1_viper']);
		expect(sim.economy.pilotLevel).toBe(1);
		expect(sim.economy.permUpgrades).toEqual(createZeroPermUpgrades());
		expect(sim.player.maxHull).toBe(FLEET_SHIPS.mk1_viper.hullBase);
		expect(sim.player.maxShield).toBe(FLEET_SHIPS.mk1_viper.shieldBase);

		const summary = sim.getSummary();
		expect(summary.dailyMode).toBe(true);
		expect(summary.startShip).toBe('valkyrie');
		expect(summary.activeFleetShip).toBe('mk1_viper');
		expect(summary.equippedLoadout).toEqual(['mk1_viper']);

		// Boss Rush supersedes dailyMode and keeps configured fleet/Armory state
		sim.startRun('ace', 'titan', 42, true, true, {
			pilotLevel: 10,
			permUpgrades: { ...createZeroPermUpgrades(), hull_plating: 2 },
			loadout: ['mk5_aegis', 'mk2_falcon'],
			startFleetShip: 'mk5_aegis'
		});
		expect(sim.bossRush).toBe(true);
		expect(sim.dailyMode).toBe(false);
		expect(sim.startShip).toBe('titan');
		expect(sim.economy.activeFleetShip).toBe('mk5_aegis');
		expect(sim.economy.loadout).toEqual(['mk5_aegis', 'mk2_falcon']);
		expect(sim.economy.pilotLevel).toBe(10);
		expect(sim.player.maxHull).toBe(FLEET_SHIPS.mk5_aegis.hullBase + 36);
	});
});
