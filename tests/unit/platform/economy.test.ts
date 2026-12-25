import { describe, expect, it } from 'vitest';
import {
	appendPurchaseId,
	applyRunRewardToWallet,
	canUnlockItem,
	computeLevelFromXp,
	computePowerupTier,
	createDefaultWallet,
	getLevelProgress,
	isValidPurchaseId,
	MAX_RECENT_PURCHASE_IDS,
	normalizeWallet,
	sanitizePurchaseIdList,
	spendWalletCoins,
	xpRequiredForLevel
} from '#lib/platform/progression/economy.js';

describe('shared economy primitives', () => {
	it('computes strictly monotonic XP thresholds and safe level clamping', () => {
		let prev = -1;
		for (let lvl = 1; lvl <= 30; lvl += 1) {
			const req = xpRequiredForLevel(lvl, 30);
			expect(req).toBeGreaterThan(prev);
			expect(computeLevelFromXp(req, 30)).toBe(lvl);
			if (lvl > 1) expect(computeLevelFromXp(req - 1, 30)).toBe(lvl - 1);
			prev = req;
		}
		expect(computeLevelFromXp(-50, 30)).toBe(1);
		expect(computeLevelFromXp(Number.NaN, 30)).toBe(1);
		expect(computeLevelFromXp(Number.POSITIVE_INFINITY, 30)).toBe(1);
		expect(computeLevelFromXp(999_999_999, 30)).toBe(30);
		expect(getLevelProgress(xpRequiredForLevel(30, 30) + 500, 30).isMaxLevel).toBe(true);
		expect(getLevelProgress(xpRequiredForLevel(30, 30) + 500, 30).progress).toBe(1);
	});

	it('maps levels to deterministic 1..5 power-up tiers', () => {
		expect(computePowerupTier(1)).toBe(1);
		expect(computePowerupTier(3)).toBe(1);
		expect(computePowerupTier(4)).toBe(2);
		expect(computePowerupTier(7)).toBe(2);
		expect(computePowerupTier(8)).toBe(3);
		expect(computePowerupTier(13)).toBe(4);
		expect(computePowerupTier(18)).toBe(5);
		expect(computePowerupTier(99)).toBe(5);
	});

	it('applies rewards, checks unlocks, and prevents negative coin balances', () => {
		const base = createDefaultWallet();
		const reward = applyRunRewardToWallet(
			base,
			{ xpDelta: 220, coinsDelta: 300, milestones: ['Lv.2'] },
			30
		);
		expect(reward.leveledUp).toBe(true);
		expect(reward.newLevel).toBe(2);
		expect(reward.wallet.coins).toBe(300);
		expect(reward.wallet.lifetimeCoins).toBe(300);

		expect(
			canUnlockItem({
				requirement: { minLevel: 2, coinCost: 250 },
				wallet: reward.wallet,
				alreadyUnlocked: false
			})
		).toEqual({ ok: true });
		expect(
			canUnlockItem({
				requirement: { minLevel: 3, coinCost: 100 },
				wallet: reward.wallet,
				alreadyUnlocked: false
			})
		).toEqual({ ok: false, reason: 'level_too_low' });
		expect(
			canUnlockItem({
				requirement: { minLevel: 1, coinCost: 500 },
				wallet: reward.wallet,
				alreadyUnlocked: false
			})
		).toEqual({ ok: false, reason: 'insufficient_coins' });
		expect(
			canUnlockItem({
				requirement: { minLevel: 1, coinCost: 0, prerequisiteId: 'mk1_viper' },
				wallet: reward.wallet,
				alreadyUnlocked: false,
				unlockedIds: []
			})
		).toEqual({ ok: false, reason: 'prerequisite_missing' });
		expect(spendWalletCoins(reward.wallet, 500)).toBeNull();
		expect(spendWalletCoins(reward.wallet, 250)?.coins).toBe(50);
	});

	it('normalizes corrupted wallets and bounds purchaseId ring buffers', () => {
		const normalized = normalizeWallet({ xp: 200, level: 99, coins: -10, lifetimeCoins: 5 }, 30);
		expect(normalized.level).toBe(2);
		expect(normalized.coins).toBe(0);
		expect(normalized.lifetimeCoins).toBe(5);

		expect(isValidPurchaseId('bad')).toBe(false);
		expect(isValidPurchaseId('buy_item_01')).toBe(true);

		let ids: readonly string[] = [];
		for (let i = 0; i < MAX_RECENT_PURCHASE_IDS + 5; i += 1) {
			ids = appendPurchaseId(ids, `purchase_${String(i).padStart(3, '0')}`);
		}
		expect(ids.length).toBe(MAX_RECENT_PURCHASE_IDS);
		expect(ids[0]).toBe('purchase_005');
		expect(sanitizePurchaseIdList(['bad', 'valid_id_1', 'valid_id_1', 123])).toEqual([
			'valid_id_1'
		]);
	});
});
