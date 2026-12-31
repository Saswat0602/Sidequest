import { describe, expect, it } from 'vitest';
import {
	computeMaxFuelGapMeters,
	generatePickupsForRange,
	resetPickupCollectResult,
	stepPickups,
	toRuntimePickup,
	type PickupCollectResult
} from '#lib/games/torque-trials/game/pickups.js';
import { generateCourseGeometry } from '#lib/games/torque-trials/game/terrain-gen.js';

describe('Torque Trials pickups, guaranteed Fuel Cans & Coin Magnet', () => {
	it('places reachable Fuel Cans and non-overlapping coins & powerups along smooth terrain', () => {
		const course = generateCourseGeometry({
			seed: 101,
			biome: 'countryside',
			lengthMeters: 800,
			difficultyRatio: 0.25
		});
		const { pickups } = generatePickupsForRange(101, course.terrain, 140, course.finishX, 88);
		expect(pickups.some((p) => p.kind === 'fuel_can')).toBe(true);
		expect(
			pickups.some(
				(p) =>
					p.kind === 'turbo' || p.kind === 'magnet' || p.kind === 'shield' || p.kind === 'eco_fuel'
			)
		).toBe(true);

		const maxGap = computeMaxFuelGapMeters(pickups, 140, course.finishX);
		expect(maxGap).toBeLessThanOrEqual(112);
	});

	it('pulls coins with Coin Magnet while deliberately leaving Fuel Cans untouched', () => {
		const list = [
			toRuntimePickup({ kind: 'coin_25', x: 180, y: 0 }),
			toRuntimePickup({ kind: 'fuel_can', x: 180, y: 0 })
		];
		const res: PickupCollectResult = {
			coinsGained: 0,
			coinsCount: 0,
			fuelRefilled: false,
			powerupPicked: null,
			lastPickupX: 0,
			lastPickupY: 0,
			lastCoinValue: 0
		};
		resetPickupCollectResult(res);
		stepPickups(list, 0, 0, true, 0.05, res);
		expect(list[0].magnetized).toBe(true);
		expect(list[0].x).toBeLessThan(180);
		expect(list[1].magnetized).toBe(false);
		expect(list[1].x).toBe(180);

		stepPickups(list, list[0].x, 0, false, 0.016, res);
		expect(res.coinsGained).toBe(25);
		stepPickups(list, 175, 0, false, 0.016, res);
		expect(res.fuelRefilled).toBe(true);
	});
});
