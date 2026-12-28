import { describe, expect, it } from 'vitest';
import {
	createDefaultMidnightApexSave,
	mergeMidnightApexSaves,
	MIDNIGHT_APEX_SAVE_SCHEMA_VERSION,
	parseMidnightApexSave,
	purchaseCarLocal,
	purchaseLiveryLocal,
	purchaseUpgradeLocal,
	summarizeMidnightApexSave
} from '#lib/games/midnight-apex/progression/save.js';

describe('Midnight Apex 3D save schema v2 & legacy migration', () => {
	it('falls back safely on corrupted payloads and migrates legacy v1 IDs seamlessly', () => {
		const fallback = parseMidnightApexSave('corrupted');
		expect(fallback).toEqual(createDefaultMidnightApexSave());
		expect(fallback.schemaVersion).toBe(MIDNIGHT_APEX_SAVE_SCHEMA_VERSION);
		expect(fallback.selectedCarId).toBe('nissan_gtr_r35');

		const migrated = parseMidnightApexSave({
			schemaVersion: 1,
			cash: 99_999_999,
			selectedCarId: 'car_10_omega_apex',
			unlockedCarIds: ['invalid', 'car_02_silvia_s15'],
			upgradeTiers: { card_twin_turbo: 99, bogus: 5 },
			highestStageCleared: 99,
			stageBestRanks: { lvl_01_harbor: 'S', lvl_02_shinjuku: 'Z' }
		});
		expect(migrated.schemaVersion).toBe(2);
		expect(migrated.cash).toBe(5_000_000);
		expect(migrated.selectedCarId).toBe('nissan_gtr_r35');
		expect(migrated.unlockedCarIds).toEqual(['nissan_gtr_r35', 'nissan_skyline_r34']);
		expect(migrated.upgradeTiers.card_twin_turbo).toBe(5);
		expect(migrated.highestStageCleared).toBe(6);
		expect(migrated.stageBestRanks.lvl_01_harbor).toBe('S');
		expect(migrated.stageBestRanks.lvl_02_shinjuku).toBeUndefined();
		expect(summarizeMidnightApexSave(migrated)).toContain('/43 cars');
	});

	it('merges saves monotonically and supports price-only purchases up to $550,000 F1', () => {
		const base = { ...createDefaultMidnightApexSave(), cash: 25_000 };
		const boughtCar = purchaseCarLocal(base, 'nissan_skyline_r34');
		expect(boughtCar?.cost).toBe(18_000);
		expect(boughtCar?.save.cash).toBe(7_000);
		expect(purchaseCarLocal(base, 'f1_redbull')).toBeNull();

		const rich = { ...boughtCar!.save, cash: 600_000 };
		const boughtF1 = purchaseCarLocal(rich, 'f1_redbull');
		expect(boughtF1?.cost).toBe(550_000);
		expect(boughtF1?.save.cash).toBe(50_000);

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
		expect(merged.unlockedCarIds).toContain('nissan_skyline_r34');
	});
});
