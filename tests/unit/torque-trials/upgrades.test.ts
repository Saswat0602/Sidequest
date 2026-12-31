import { describe, expect, it } from 'vitest';
import {
	computeEffectiveVehicle,
	computePowerupDuration,
	computeStatBars,
	createDefaultVehicleUpgrades,
	getUpgradeCost,
	MAX_UPGRADE_RANK,
	sanitizeUpgradeRank,
	UPGRADE_KEYS
} from '#lib/games/torque-trials/game/upgrades.js';
import { VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';

describe('Torque Trials upgrade curves & effective vehicle profiles', () => {
	it('escalates upgrade costs monotonically and returns null at max rank', () => {
		for (const key of UPGRADE_KEYS) {
			let prev = 0;
			for (let rank = 0; rank < MAX_UPGRADE_RANK; rank += 1) {
				const cost = getUpgradeCost(key, rank);
				expect(cost).not.toBeNull();
				expect(cost ?? 0).toBeGreaterThan(prev);
				prev = cost ?? 0;
			}
			expect(getUpgradeCost(key, MAX_UPGRADE_RANK)).toBeNull();
		}
		expect(sanitizeUpgradeRank(-4)).toBe(0);
		expect(sanitizeUpgradeRank(99)).toBe(MAX_UPGRADE_RANK);
	});

	it('boosts buggy speed past 980 px/s at rank 5 and keeps base rank-0 >= 760 px/s', () => {
		const base = VEHICLE_PROFILES.buggy_mk1;
		const r0 = computeEffectiveVehicle(base, createDefaultVehicleUpgrades());
		expect(r0.maxForwardSpeed).toBeGreaterThanOrEqual(760);

		const r5 = computeEffectiveVehicle(base, {
			engine: 5,
			suspension: 5,
			tyres: 5,
			fuel: 5
		});
		expect(r5.maxForwardSpeed).toBeGreaterThan(980);
		expect(r5.engineTorque).toBeGreaterThan(r0.engineTorque);
		expect(r5.gripMultiplier).toBeGreaterThan(r0.gripMultiplier);
		expect(r5.fuelCapacity).toBeGreaterThan(r0.fuelCapacity);
		expect(r5.fuelDrainPerSec).toBeLessThan(r0.fuelDrainPerSec);
		expect(computePowerupDuration('turbo', 5)).toBeGreaterThan(computePowerupDuration('turbo', 0));

		const bars0 = computeStatBars(r0);
		const bars5 = computeStatBars(r5);
		expect(bars5.speed).toBeGreaterThan(bars0.speed);
		expect(bars5.fuel).toBeGreaterThan(bars0.fuel);
	});
});
