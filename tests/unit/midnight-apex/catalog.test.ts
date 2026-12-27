import { describe, expect, it } from 'vitest';
import { CARS, getCarById, LIVERIES } from '#lib/games/midnight-apex/game/cars.js';
import { HEAT_TIERS } from '#lib/games/midnight-apex/game/constants.js';
import { DISTRICTS } from '#lib/games/midnight-apex/game/levels.js';
import {
	computeEffectiveStats,
	getUpgradeTierCost,
	RUN_PERKS,
	UPGRADES
} from '#lib/games/midnight-apex/game/upgrades.js';

describe('Midnight Apex 3D pure data catalogs', () => {
	it('ships 10 unique cars, 6 liveries, 6 districts, 8 shop upgrades, 6 run perks, and 5 Heat tiers', () => {
		expect(CARS).toHaveLength(10);
		expect(new Set(CARS.map((c) => c.id)).size).toBe(10);
		expect(LIVERIES).toHaveLength(6);
		expect(DISTRICTS).toHaveLength(6);
		expect(UPGRADES).toHaveLength(8);
		expect(RUN_PERKS).toHaveLength(6);
		expect(HEAT_TIERS).toHaveLength(5);

		expect(DISTRICTS[0]?.boss).toBeNull();
		expect(DISTRICTS[1]?.boss?.name).toBe('KITSUNE-Z');
		expect(DISTRICTS[5]?.boss?.twoPhase).toBe(true);
		expect(CARS[9]?.bossUnlockOnly).toBe(true);
	});

	it('computes car perks, upgrade tiers, and Mythic Gear 7 ECU scaling accurately', () => {
		const apex = getCarById('car_01_apex_gtr');
		const base = computeEffectiveStats(apex, {}, []);
		expect(base.maxGear).toBe(6);
		expect(base.nearMissNitroGain).toBe(21);

		const tuned = computeEffectiveStats(
			apex,
			{
				card_twin_turbo: 5,
				card_plasma_nitro: 2,
				card_carbon_chassis: 3,
				card_emp_jammer: 3,
				card_magnet_ecu: 3,
				card_overclock_ecu: 1
			},
			['card_ghost_phase', 'card_bounty_mult']
		);
		expect(tuned.maxGear).toBe(7);
		expect(tuned.topSpeed).toBe(apex.topSpeed + 90 + 35);
		expect(tuned.boostSpeed).toBe(apex.boostSpeed + 40 + 35);
		expect(tuned.maxHull).toBe(apex.hull + 75);
		expect(tuned.empCooldownSec).toBe(14);
		expect(tuned.magnetLanes).toBe(4);
		expect(tuned.phaseCloakOnBoost).toBe(true);
		expect(tuned.bountyMult).toBe(2);
		expect(getUpgradeTierCost('card_twin_turbo', 0)).toBe(1500);
		expect(getUpgradeTierCost('card_twin_turbo', 5)).toBeNull();

		const ronin = computeEffectiveStats(getCarById('car_07_ronin_rx'), {}, []);
		expect(ronin.maxCombo).toBe(20);
		expect(ronin.comboWindowSec).toBe(6.5);
	});
});
