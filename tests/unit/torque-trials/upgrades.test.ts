import { describe, expect, it } from 'vitest';
import {
	computeEffectiveVehicle,
	computePowerupDuration,
	computeStatBars,
	createDefaultVehicleUpgrades,
	getUpgradeCost,
	MAX_UPGRADE_RANK,
	migrateLegacyRank,
	MIN_UPGRADE_RANK,
	sanitizeUpgradeRank,
	UPGRADE_KEYS
} from '#lib/games/torque-trials/game/upgrades.js';
import { VEHICLE_PROFILES } from '#lib/games/torque-trials/game/vehicles.js';

describe('Torque Trials Lv.1-20 upgrade curves & effective vehicle profiles', () => {
	it('escalates upgrade costs monotonically from Lv.1 to Lv.20 and returns null at max', () => {
		for (const key of UPGRADE_KEYS) {
			let prev = 0;
			for (let lvl = MIN_UPGRADE_RANK; lvl < MAX_UPGRADE_RANK; lvl += 1) {
				const cost = getUpgradeCost(key, lvl);
				expect(cost).not.toBeNull();
				expect(cost ?? 0).toBeGreaterThan(prev);
				prev = cost ?? 0;
			}
			expect(getUpgradeCost(key, MAX_UPGRADE_RANK)).toBeNull();
		}
		expect(sanitizeUpgradeRank(-4)).toBe(MIN_UPGRADE_RANK);
		expect(sanitizeUpgradeRank(99)).toBe(MAX_UPGRADE_RANK);
		expect(migrateLegacyRank(0)).toBe(1);
		expect(migrateLegacyRank(5)).toBe(16);
	});

	it('boosts buggy speed & 4th-pillar traits cleanly from Lv.1 to Lv.20', () => {
		const base = VEHICLE_PROFILES.buggy_mk1;
		const r1 = computeEffectiveVehicle(base, createDefaultVehicleUpgrades());
		expect(r1.maxForwardSpeed).toBeGreaterThanOrEqual(760);

		const r20 = computeEffectiveVehicle(base, {
			engine: 20,
			suspension: 20,
			tyres: 20,
			fuel: 20
		});
		expect(r20.maxForwardSpeed).toBeGreaterThan(1000);
		expect(r20.engineTorque).toBeGreaterThan(r1.engineTorque);
		expect(r20.gripMultiplier).toBeGreaterThan(r1.gripMultiplier);
		expect(r20.fuelCapacity).toBeGreaterThan(r1.fuelCapacity);
		expect(r20.fuelDrainPerSec).toBeLessThan(r1.fuelDrainPerSec);
		expect(computePowerupDuration('turbo', 20)).toBeGreaterThan(computePowerupDuration('turbo', 1));

		const bars1 = computeStatBars(r1);
		const bars20 = computeStatBars(r20);
		expect(bars20.speed).toBeGreaterThan(bars1.speed);
		expect(bars20.fuel).toBeGreaterThan(bars1.fuel);

		// Vehicle-specific 4th pillar: 4wd raises driveSplitFront, downforce raises downforceCoeff
		const awd = computeEffectiveVehicle(
			{ ...base, fourthPillar: '4wd', driveSplitFront: 0.1 },
			{ engine: 1, suspension: 1, tyres: 1, fuel: 15 }
		);
		expect(awd.driveSplitFront).toBeGreaterThan(0.25);
		const aero = computeEffectiveVehicle(
			{ ...base, fourthPillar: 'downforce', downforceCoeff: 0.0004 },
			{ engine: 1, suspension: 1, tyres: 1, fuel: 15 }
		);
		expect(aero.downforceCoeff).toBeGreaterThan(0.0008);
	});
});
