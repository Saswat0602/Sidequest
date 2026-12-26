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
import { NEBULA_WORLD_W, type NebulaInputFrame } from '#lib/games/nebula-dash/game/types.js';

function createIdleInput(overrides: Partial<NebulaInputFrame> = {}): NebulaInputFrame {
	return {
		moveX: 0,
		moveY: 0,
		pointerActive: false,
		pointerTargetX: NEBULA_WORLD_W * 0.5,
		pointerTargetY: 600,
		firing: false,
		autoFireTogglePressed: false,
		dashPressed: false,
		empPressed: false,
		swapShip: null,
		swapBayIndex: null,
		cycleShipDelta: 0,
		...overrides
	};
}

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

	it('pays balanced multi-run XP and Aether Shards and gates < 20s anti-farm bonus', () => {
		const reward = computePilotRunReward({
			difficulty: 'ace',
			score: 24_000,
			sectorReached: 3,
			kills: 65,
			bossesDefeated: 1,
			victory: false,
			bossRush: false,
			starCrystalsCollected: 18,
			bankedCrystals: 14,
			unbankedCrystals: 4,
			durationMs: 180_000,
			currentXp: 0,
			creditMagnetRank: 0
		});
		expect(reward.xpDelta).toBeGreaterThan(250);
		expect(reward.coinsDelta).toBe(315);
		expect(reward.milestones).toContain('Pilot Lv.3');
		expect(reward.milestones).toContain('Falcon unlocked to buy');

		// Suicide-farm floor (< 20s): PerformanceBonus must be 0, only unbanked shards pay out
		const farmReward = computePilotRunReward({
			difficulty: 'nightmare',
			score: 2_000,
			sectorReached: 1,
			kills: 8,
			bossesDefeated: 0,
			victory: false,
			bossRush: true,
			starCrystalsCollected: 0,
			bankedCrystals: 0,
			unbankedCrystals: 0,
			durationMs: 12_000,
			currentXp: 0,
			creditMagnetRank: 0
		});
		expect(farmReward.coinsDelta).toBe(0);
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

describe('nebula-dash in-flight 3-bay loadout swapping', () => {
	it('swaps equipped bays, preserves hull/shield ratios and Armory/shop bonuses, and enforces 3.5s cooldown', () => {
		const sim = new NebulaSimulation();
		const dt = 1 / 60;
		sim.startRun('ace', 'valkyrie', 99, false, false, {
			pilotLevel: 12,
			permUpgrades: { ...createZeroPermUpgrades(), hull_plating: 2, shield_matrix: 3 },
			loadout: ['mk1_viper', 'mk5_aegis', 'mk4_phantom'],
			startFleetShip: 'mk1_viper'
		});

		// Simulate in-run Hangar shop hull & shield upgrades on top of Armory bonuses
		sim.player.shopLevels.maxhull = 2;
		sim.player.shopLevels.shield = 1;
		sim.player.maxHull = FLEET_SHIPS.mk1_viper.hullBase + 2 * 18 + 2 * 35;
		sim.player.maxShield = FLEET_SHIPS.mk1_viper.shieldBase + 3 * 14 + 1 * 25;
		sim.player.hull = Math.round(sim.player.maxHull * 0.5);
		sim.player.shield = Math.round(sim.player.maxShield * 0.4);
		sim.player.shieldRegenDelay = 5;

		const hullRatio = sim.player.hull / sim.player.maxHull;
		const shieldRatio = sim.player.shield / sim.player.maxShield;

		const ev1 = sim.step(createIdleInput({ swapBayIndex: 1 }), dt);
		expect(ev1.shipSwapped).toBe(true);
		expect(sim.economy.activeFleetShip).toBe('mk5_aegis');
		expect(sim.player.shipId).toBe('titan');
		expect(sim.getSummary().activeFleetShip).toBe('mk5_aegis');

		const expectedMaxHull = FLEET_SHIPS.mk5_aegis.hullBase + 2 * 18 + 2 * 35;
		const expectedMaxShield = FLEET_SHIPS.mk5_aegis.shieldBase + 3 * 14 + 1 * 25;
		expect(sim.player.maxHull).toBe(expectedMaxHull);
		expect(sim.player.maxShield).toBe(expectedMaxShield);
		expect(sim.player.hull).toBe(Math.round(hullRatio * expectedMaxHull));
		expect(sim.player.shield).toBe(Math.round(shieldRatio * expectedMaxShield));
		expect(sim.player.hull).toBeLessThan(expectedMaxHull);
		expect(sim.player.shield).toBeLessThan(expectedMaxShield);
		expect(sim.player.swapCooldown).toBeCloseTo(3.5 - dt, 4);

		// Cooldown blocks both direct bay swap and Q-cycle swap until 3.5s elapses
		const evBlocked = sim.step(createIdleInput({ swapBayIndex: 2 }), dt);
		expect(evBlocked.shipSwapped).toBe(false);
		expect(sim.economy.activeFleetShip).toBe('mk5_aegis');

		for (let i = 0; i < 200; i += 1) {
			sim.step(createIdleInput(), dt);
		}
		expect(sim.player.swapCooldown).toBeGreaterThan(0);
		expect(sim.step(createIdleInput({ cycleShipDelta: 1 }), dt).shipSwapped).toBe(false);

		for (let i = 0; i < 20; i += 1) {
			sim.step(createIdleInput(), dt);
		}
		expect(sim.player.swapCooldown).toBe(0);

		const ev2 = sim.step(createIdleInput({ swapBayIndex: 2 }), dt);
		expect(ev2.shipSwapped).toBe(true);
		expect(sim.economy.activeFleetShip).toBe('mk4_phantom');
		expect(sim.player.shipId).toBe('spectre');
		expect(sim.player.maxHull).toBe(FLEET_SHIPS.mk4_phantom.hullBase + 2 * 18 + 2 * 35);
		expect(sim.player.maxShield).toBe(FLEET_SHIPS.mk4_phantom.shieldBase + 3 * 14 + 1 * 25);
	});

	it('prevents swapping to unequipped, out-of-range, same-bay, or Daily Op locked bays', () => {
		const sim = new NebulaSimulation();
		const dt = 1 / 60;
		sim.startRun('ace', 'valkyrie', 77, false, false, {
			pilotLevel: 5,
			permUpgrades: createZeroPermUpgrades(),
			loadout: ['mk1_viper', 'mk2_falcon'],
			startFleetShip: 'mk1_viper'
		});

		for (const invalidBay of [-1, 0, 2, 5]) {
			const ev = sim.step(createIdleInput({ swapBayIndex: invalidBay }), dt);
			expect(ev.shipSwapped).toBe(false);
			expect(sim.economy.activeFleetShip).toBe('mk1_viper');
			expect(sim.player.swapCooldown).toBe(0);
		}

		// Daily Op restricts loadout to single stock bay ['mk1_viper']
		sim.startRun('ace', 'spectre', 20261225, true, false, {
			pilotLevel: 20,
			permUpgrades: createZeroPermUpgrades(),
			loadout: ['mk8_valkyrie', 'mk6_seraphim', 'mk4_phantom'],
			startFleetShip: 'mk8_valkyrie'
		});
		expect(sim.step(createIdleInput({ swapBayIndex: 1 }), dt).shipSwapped).toBe(false);
		expect(sim.step(createIdleInput({ swapBayIndex: 2 }), dt).shipSwapped).toBe(false);
		expect(sim.economy.activeFleetShip).toBe('mk1_viper');
	});
});
