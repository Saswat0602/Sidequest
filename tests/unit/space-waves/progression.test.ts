import { describe, expect, it } from 'vitest';
import {
	applyRunXpAndUnlocks,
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
import { xpForLevel } from '#lib/games/space-waves/progression/leveling.js';

describe('Space Waves v2 Diamond Economy, Cosmetics & Level-Up Unlocks', () => {
	it('ships 18 arrows, 12 trail styles, and 16 colors with unique IDs', () => {
		expect(SW_ARROW_CATALOG.length).toBe(18);
		expect(SW_TRAIL_CATALOG.length).toBe(12);
		expect(SW_COLOR_CATALOG.length).toBe(16);
		expect(new Set(SW_ARROW_CATALOG.map((a) => a.id)).size).toBe(18);
		expect(new Set(SW_TRAIL_CATALOG.map((t) => t.id)).size).toBe(12);
		expect(new Set(SW_COLOR_CATALOG.map((c) => c.id)).size).toBe(16);
		expect(SW_COLOR_CATALOG.filter((c) => c.gradientStops).length).toBe(4);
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

	it('handles cosmetic purchases, equipping, blocks buying level-only skins, and unlocks Special World', () => {
		const rich = { ...createDefaultSaveData(), diamonds: 3000 };
		const bought = purchaseOrEquipCosmetic(rich, 'arrows', 'cyber');
		expect(bought).not.toBeNull();
		expect(bought!.diamonds).toBe(2500);
		expect(bought!.equipped.arrow).toBe('cyber');
		expect(bought!.ownedSkins.arrows).toContain('cyber');

		// Level-only skin cannot be bought with diamonds before leveling up
		expect(purchaseOrEquipCosmetic(bought!, 'arrows', 'dart')).toBeNull();

		// Re-equipping owned is free
		const reequip = purchaseOrEquipCosmetic(bought!, 'arrows', 'classic');
		expect(reequip!.diamonds).toBe(2500);

		// Unlock Special World via diamonds
		const unlocked = unlockSpecialWorld(bought!, SPECIAL_WORLD_ID);
		expect(unlocked).not.toBeNull();
		expect(unlocked!.diamonds).toBe(2500 - SPECIAL_WORLD_COST);
		expect(unlocked!.unlockedWorlds).toContain(SPECIAL_WORLD_ID);

		// Cannot afford rainbow (7000) with 500 remaining
		expect(purchaseOrEquipCosmetic(unlocked!, 'colors', 'rainbow')).toBeNull();
	});

	it('auto-unlocks milestone skins and Special World when reaching Lv.15', () => {
		const base = createDefaultSaveData();
		const res = applyRunXpAndUnlocks(base, xpForLevel(15));
		expect(res.nextLevel).toBe(15);
		expect(res.specialWorldUnlocked).toBe(true);
		expect(res.state.unlockedWorlds).toContain(SPECIAL_WORLD_ID);
		expect(res.state.ownedSkins.colors).toContain('cobalt');
		expect(res.state.ownedSkins.trails).toContain('dashed');
		expect(res.state.ownedSkins.arrows).toContain('dart');
		expect(res.state.ownedSkins.arrows).toContain('rocket');
	});
});
