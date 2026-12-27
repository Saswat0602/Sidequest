import { describe, expect, it } from 'vitest';
import {
	createDefaultFlipSliceSave,
	mergeFlipSliceSaves,
	parseFlipSliceSave,
	purchaseBladeLocal
} from '#lib/games/flip-slice/progression/save.js';

describe('Flip Slice save schema, merge, and blade purchase', () => {
	it('recovers cleanly from corrupted inputs and merges progress monotonically', () => {
		expect(parseFlipSliceSave('corrupt')).toEqual(createDefaultFlipSliceSave());
		const parsed = parseFlipSliceSave({
			coins: 999999999,
			highestStage: 500,
			equippedBlade: 'solar_greatsword', // not owned!
			unlockedBlades: ['tactical_tanto', 'cyber_katana']
		});
		expect(parsed.coins).toBe(500_000);
		expect(parsed.highestStage).toBe(11);
		expect(parsed.equippedBlade).toBe('tactical_tanto');

		const local = { ...createDefaultFlipSliceSave(), bestScore: 12_000, coins: 400 };
		const cloud = {
			...createDefaultFlipSliceSave(),
			highestStage: 4,
			unlockedBlades: ['tactical_tanto', 'twin_sai_kunai'] as const
		};
		const merged = mergeFlipSliceSaves(local, cloud);
		expect(merged.bestScore).toBe(12_000);
		expect(merged.highestStage).toBe(4);
		expect(merged.unlockedBlades).toContain('twin_sai_kunai');
	});

	it('purchases unlocked blades when coins suffice and rejects duplicate/unaffordable buys', () => {
		const broke = createDefaultFlipSliceSave();
		expect(purchaseBladeLocal(broke, 'twin_sai_kunai')).toBeNull();
		const rich = { ...broke, coins: 300 };
		const bought = purchaseBladeLocal(rich, 'twin_sai_kunai');
		expect(bought?.coins).toBe(50);
		expect(bought?.equippedBlade).toBe('twin_sai_kunai');
		expect(bought ? purchaseBladeLocal(bought, 'twin_sai_kunai') : 'err').toBeNull();
	});
});
