import { describe, expect, it } from 'vitest';
import {
	CHEST_GOLD_COINS,
	CHEST_GOLD_GEMS,
	CHEST_WOOD_COINS,
	CHEST_WOOD_GEMS,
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
			toRuntimePickup({ kind: 'fuel_can', x: 180, y: 0 }),
			toRuntimePickup({ kind: 'gem', x: 240, y: 0 }),
			toRuntimePickup({ kind: 'chest_wood', x: 300, y: 0 }),
			toRuntimePickup({ kind: 'chest_gold', x: 360, y: 0 }),
			toRuntimePickup({ kind: 'battery', x: 420, y: 0 })
		];
		const res: PickupCollectResult = {
			coinsGained: 0,
			coinsCount: 0,
			gemsGained: 0,
			chestOpened: null,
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

		// Gems, Wood/Gold chests, and EV Battery collect strictly once
		stepPickups(list, 240, 0, false, 0.016, res);
		expect(res.gemsGained).toBe(1);
		stepPickups(list, 300, 0, false, 0.016, res);
		expect(res.coinsGained).toBe(CHEST_WOOD_COINS);
		expect(res.gemsGained).toBe(CHEST_WOOD_GEMS);
		expect(res.chestOpened).toBe('wood');
		stepPickups(list, 360, 0, false, 0.016, res);
		expect(res.coinsGained).toBe(CHEST_GOLD_COINS);
		expect(res.gemsGained).toBe(CHEST_GOLD_GEMS);
		expect(res.chestOpened).toBe('gold');
		stepPickups(list, 420, 0, false, 0.016, res);
		expect(res.fuelRefilled).toBe(true);
	});

	it('collects ground coins across all 12 vehicles including tall suspension Monster & Crawler rigs', async () => {
		const { TorqueTrialsSimulation } = await import(
			'#lib/games/torque-trials/game/simulation.js'
		);
		const { getTorqueStage } = await import('#lib/games/torque-trials/game/stages.js');
		const { VEHICLE_ORDER } = await import('#lib/games/torque-trials/game/vehicles.js');
		const base = getTorqueStage(0);
		for (const vid of VEHICLE_ORDER) {
			const flat = {
				...base,
				terrain: [
					{ x: 0, y: 420 },
					{ x: 2_000, y: 420 }
				],
				bridges: [],
				seesaws: [],
				props: [],
				pickups: [{ kind: 'coin_5' as const, x: 140, y: 420 - 30 }]
			};
			const sim = new TorqueTrialsSimulation(flat);
			sim.loadStage(flat, 'campaign', vid, null, 'playing');
			sim.step({ gas: false, brake: false }, 1 / 60);
			expect(sim.stunts.pickupCoins, `rig ${vid} missed ground coin`).toBe(5);
		}
	});
});
