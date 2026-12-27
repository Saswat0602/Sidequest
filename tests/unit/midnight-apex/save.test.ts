import { describe, expect, it } from 'vitest';
import {
	createDefaultMidnightApexSave,
	mergeMidnightApexSaves,
	parseMidnightApexSave,
	purchaseCarLocal,
	purchaseLiveryLocal,
	purchaseUpgradeLocal
} from '#lib/games/midnight-apex/progression/save.js';

describe('Midnight Apex 3D save schema & purchases', () => {
	it('falls back safely on corrupted payloads and clamps malformed numeric fields', () => {
		const fallback = parseMidnightApexSave('corrupted');
		expect(fallback).toEqual(createDefaultMidnightApexSave());

		const parsed = parseMidnightApexSave({
			cash: 99_999_999,
			selectedCarId: 'car_10_omega_apex',
			unlockedCarIds: ['invalid', 'car_02_silvia_s15'],
			upgradeTiers: { card_twin_turbo: 99, bogus: 5 },
			highestStageCleared: 99,
			stageBestRanks: { lvl_01_harbor: 'S', lvl_02_shinjuku: 'Z' }
		});
		expect(parsed.cash).toBe(5_000_000);
		expect(parsed.selectedCarId).toBe('car_01_apex_gtr');
		expect(parsed.unlockedCarIds).toEqual(['car_01_apex_gtr', 'car_02_silvia_s15']);
		expect(parsed.upgradeTiers.card_twin_turbo).toBe(5);
		expect(parsed.highestStageCleared).toBe(6);
		expect(parsed.stageBestRanks.lvl_01_harbor).toBe('S');
		expect(parsed.stageBestRanks.lvl_02_shinjuku).toBeUndefined();
	});

	it('merges saves monotonically and gates car/upgrade/livery purchases properly', () => {
		const base = { ...createDefaultMidnightApexSave(), cash: 10_000, highestStageCleared: 1 };
		const boughtCar = purchaseCarLocal(base, 'car_02_silvia_s15');
		expect(boughtCar?.cost).toBe(4500);
		expect(boughtCar?.save.cash).toBe(5500);
		expect(purchaseCarLocal(base, 'car_10_omega_apex')).toBeNull();
		expect(purchaseCarLocal(base, 'car_03_venom_v8')).toBeNull();

		const boughtUpg = purchaseUpgradeLocal(boughtCar!.save, 'card_twin_turbo');
		expect(boughtUpg?.cost).toBe(1500);
		expect(boughtUpg?.save.upgradeTiers.card_twin_turbo).toBe(1);

		const boughtLiv = purchaseLiveryLocal(boughtUpg!.save, 'tokyo');
		expect(boughtLiv?.save.selectedLivery).toBe('tokyo');

		const merged = mergeMidnightApexSaves(boughtLiv!.save, {
			...createDefaultMidnightApexSave(),
			highestStageCleared: 4,
			endlessBestScore: 42_000,
			stageBestRanks: { lvl_01_harbor: 'A' }
		});
		expect(merged.highestStageCleared).toBe(4);
		expect(merged.endlessBestScore).toBe(42_000);
		expect(merged.unlockedCarIds).toContain('car_02_silvia_s15');
	});
});
