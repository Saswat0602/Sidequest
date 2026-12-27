import { describe, expect, it } from 'vitest';
import {
	canClaimDailyWheel,
	claimDailyWheel,
	computeClassicRunReward,
	createDefaultSaveData,
	purchaseOrEquipCosmetic,
	SPECIAL_WORLD_COST,
	SPECIAL_WORLD_ID,
	SW_ARROW_CATALOG,
	SW_COLOR_CATALOG,
	SW_TRAIL_CATALOG,
	unlockSpecialWorld
} from '#lib/games/space-waves/progression/economy.js';

describe('Space Waves Diamond Economy & Cosmetics', () => {
	it('ships 12 arrows, 8 trails, and 12 colors', () => {
		expect(SW_ARROW_CATALOG.length).toBe(12);
		expect(SW_TRAIL_CATALOG.length).toBe(8);
		expect(SW_COLOR_CATALOG.length).toBe(12);
	});

	it('awards PB-delta diamonds once and prevents first-10% farming', () => {
		expect(computeClassicRunReward(0, 10, 'green')).toBe(10);
		expect(computeClassicRunReward(10, 10, 'green')).toBe(0);
		expect(computeClassicRunReward(50, 10, 'red')).toBe(0);
		expect(computeClassicRunReward(80, 100, 'red')).toBe(20 * 5 + 400);
		expect(computeClassicRunReward(100, 100, 'red')).toBe(0);
	});

	it('enforces strictly one Daily Wheel spin per UTC calendar day', () => {
		const base = createDefaultSaveData();
		const day1 = Date.UTC(2026, 11, 27, 10, 0, 0);
		const day1Later = Date.UTC(2026, 11, 27, 23, 59, 0);
		const day2 = Date.UTC(2026, 11, 28, 0, 1, 0);

		expect(canClaimDailyWheel(base, day1)).toBe(true);
		const first = claimDailyWheel(base, 0.5, day1);
		expect(first).not.toBeNull();
		expect(first!.awarded).toBeGreaterThanOrEqual(250);
		expect(first!.awarded).toBeLessThanOrEqual(1000);
		expect(canClaimDailyWheel(first!.state, day1Later)).toBe(false);
		expect(claimDailyWheel(first!.state, 0.9, day1Later)).toBeNull();
		expect(canClaimDailyWheel(first!.state, day2)).toBe(true);
	});

	it('handles cosmetic purchases, equipping, and Special World 2000 unlock', () => {
		const rich = { ...createDefaultSaveData(), diamonds: 3000 };
		const bought = purchaseOrEquipCosmetic(rich, 'arrows', 'cyber');
		expect(bought).not.toBeNull();
		expect(bought!.diamonds).toBe(2500);
		expect(bought!.equipped.arrow).toBe('cyber');
		expect(bought!.ownedSkins.arrows).toContain('cyber');

		// Re-equipping is free
		const reequip = purchaseOrEquipCosmetic(bought!, 'arrows', 'classic');
		expect(reequip!.diamonds).toBe(2500);

		// Unlock Special World
		const unlocked = unlockSpecialWorld(bought!, SPECIAL_WORLD_ID);
		expect(unlocked).not.toBeNull();
		expect(unlocked!.diamonds).toBe(2500 - SPECIAL_WORLD_COST);
		expect(unlocked!.unlockedWorlds).toContain(SPECIAL_WORLD_ID);

		// Cannot afford expensive item with 500 remaining
		expect(purchaseOrEquipCosmetic(unlocked!, 'arrows', 'singularity')).toBeNull();
	});
});
