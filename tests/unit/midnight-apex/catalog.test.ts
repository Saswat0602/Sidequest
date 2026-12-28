import { describe, expect, it } from 'vitest';
import {
	CARS,
	getCarById,
	LEGACY_CAR_ID_MAP,
	LIVERIES,
	POLICE_MODEL_REFS,
	resolveCarId
} from '#lib/games/midnight-apex/game/cars.js';
import { HEAT_TIERS } from '#lib/games/midnight-apex/game/constants.js';
import { DISTRICTS } from '#lib/games/midnight-apex/game/levels.js';
import {
	computeEffectiveStats,
	getUpgradeTierCost,
	RUN_PERKS,
	UPGRADES
} from '#lib/games/midnight-apex/game/upgrades.js';

describe('Midnight Apex 3D pure data catalogs', () => {
	it('ships 43 unique cars, 2 police refs, 6 liveries, 6 districts, 8 upgrades, 6 perks, and 5 Heat tiers', () => {
		expect(CARS).toHaveLength(43);
		expect(new Set(CARS.map((c) => c.id)).size).toBe(43);
		expect(new Set(CARS.map((c) => c.modelFile)).size).toBe(43);
		expect(POLICE_MODEL_REFS).toHaveLength(2);
		expect(new Set(POLICE_MODEL_REFS.map((p) => p.file)).size).toBe(2);

		const classCounts = CARS.reduce<Record<string, number>>((acc, c) => {
			acc[c.carClass] = (acc[c.carClass] ?? 0) + 1;
			return acc;
		}, {});
		expect(classCounts).toEqual({ C: 6, B: 9, A: 8, S: 10, 'S+': 5, F1: 5 });

		for (const car of CARS) {
			expect(car.unlockCost).toBeGreaterThanOrEqual(0);
			expect(car.unlockCost).toBeLessThanOrEqual(550_000);
			expect(car.handling).toBeGreaterThan(15);
			expect(car.mesh3D.length).toBeCloseTo(car.targetLengthM, 2);
		}
		for (const [legacyId, canonicalId] of Object.entries(LEGACY_CAR_ID_MAP)) {
			expect(resolveCarId(legacyId)).toBe(canonicalId);
			expect(CARS.some((c) => c.id === canonicalId)).toBe(true);
		}

		expect(LIVERIES).toHaveLength(6);
		expect(DISTRICTS).toHaveLength(6);
		expect(UPGRADES).toHaveLength(8);
		expect(RUN_PERKS).toHaveLength(6);
		expect(HEAT_TIERS).toHaveLength(5);
		expect(DISTRICTS[0]?.boss).toBeNull();
		expect(DISTRICTS[1]?.boss?.name).toBe('KITSUNE-Z');
		expect(DISTRICTS[5]?.boss?.twoPhase).toBe(true);
	});

	it('computes car powerTraits, F1 downforce multipliers, and Mythic Gear 7 ECU scaling accurately', () => {
		const gtr = getCarById('nissan_gtr_r35');
		const base = computeEffectiveStats(gtr, {}, []);
		expect(base.maxGear).toBe(6);
		expect(base.nearMissNitroGain).toBe(21);
		expect(base.launchAccelMult).toBeCloseTo(1.22, 2);

		const tuned = computeEffectiveStats(
			gtr,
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
		expect(tuned.topSpeed).toBe(gtr.topSpeed + 90 + 35);
		expect(tuned.boostSpeed).toBe(gtr.boostSpeed + 40 + 35);
		expect(tuned.maxHull).toBe(gtr.hull + 75);
		expect(tuned.empCooldownSec).toBe(14);
		expect(tuned.magnetLanes).toBe(4);
		expect(tuned.phaseCloakOnBoost).toBe(true);
		expect(tuned.bountyMult).toBe(2);
		expect(getUpgradeTierCost('card_twin_turbo', 0)).toBe(1500);
		expect(getUpgradeTierCost('card_twin_turbo', 5)).toBeNull();

		const redbull = getCarById('f1_redbull');
		const f1Stats = computeEffectiveStats(redbull, {}, []);
		expect(f1Stats.isF1).toBe(true);
		expect(f1Stats.lateralGripMult).toBeCloseTo(2.2, 2);
		expect(f1Stats.curveImmunity).toBe(true);
		expect(f1Stats.drsAero).toBe(true);
		expect(f1Stats.boostSpeed).toBe(535);

		const mercF1 = computeEffectiveStats(getCarById('f1_mercedes_w15'), {}, []);
		expect(mercF1.chopperMineJammer).toBe(true);
	});
});
