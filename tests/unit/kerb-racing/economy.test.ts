import { describe, expect, it } from 'vitest';
import { canUnlockItem } from '#lib/platform/progression/economy.js';
import {
	CAR_UNLOCK_RULES,
	computeKerbDrsCoolingBonus,
	computeKerbRunReward,
	createDefaultGarageUpgrades,
	createDefaultKerbWallet,
	formatGarageStatDelta,
	GARAGE_UPGRADE_TRACKS,
	getGarageUpgradeCost,
	getUtcDayKey,
	LIVERY_UNLOCK_RULES,
	sanitizeGarageUpgrades,
	sanitizeUnlockedCars,
	sanitizeUnlockedLiveries
} from '#lib/games/kerb-racing/progression/economy.js';

describe('Kerb Racing economy, unlock rules & anti-lap-farm payouts', () => {
	it('keeps Apex GT3 and 3 starter liveries free at Lv.1 and gates higher cars/liveries', () => {
		const lv1 = createDefaultKerbWallet();
		expect(CAR_UNLOCK_RULES.gt3).toEqual({ minLevel: 1, coinCost: 0 });
		expect(
			canUnlockItem({
				requirement: CAR_UNLOCK_RULES.drift,
				wallet: lv1,
				alreadyUnlocked: false
			})
		).toEqual({ ok: false, reason: 'level_too_low' });
		expect(
			canUnlockItem({
				requirement: CAR_UNLOCK_RULES.drift,
				wallet: { xp: 600, level: 3, coins: 400, lifetimeCoins: 400 },
				alreadyUnlocked: false
			})
		).toEqual({ ok: true });
		expect(
			canUnlockItem({
				requirement: CAR_UNLOCK_RULES.v10,
				wallet: { xp: 1200, level: 5, coins: 2000, lifetimeCoins: 2000 },
				alreadyUnlocked: false
			})
		).toEqual({ ok: false, reason: 'level_too_low' });

		expect(LIVERY_UNLOCK_RULES.crimson.coinCost).toBe(0);
		expect(LIVERY_UNLOCK_RULES.white.coinCost).toBe(0);
		expect(LIVERY_UNLOCK_RULES.cobalt.coinCost).toBe(0);
		expect(LIVERY_UNLOCK_RULES.amber.minLevel).toBeGreaterThan(1);
		expect(sanitizeUnlockedCars(['invalid', 'v10'])).toEqual(['gt3', 'v10']);
		expect(sanitizeUnlockedLiveries(['bad', 'mint'])).toEqual([
			'crimson',
			'white',
			'cobalt',
			'mint'
		]);
	});

	it('defines 5 garage upgrade tracks with monotonic costs and formatted stat deltas', () => {
		expect(GARAGE_UPGRADE_TRACKS).toHaveLength(5);
		expect(createDefaultGarageUpgrades()).toEqual({
			engine: 0,
			aero: 0,
			brakes: 0,
			tyres: 0,
			drs: 0
		});
		expect(sanitizeGarageUpgrades({ engine: 99, aero: -2, brakes: 3 })).toEqual({
			engine: 5,
			aero: 0,
			brakes: 3,
			tyres: 0,
			drs: 0
		});
		for (const track of GARAGE_UPGRADE_TRACKS) {
			expect(getGarageUpgradeCost(track.id, 1)).toBeGreaterThan(getGarageUpgradeCost(track.id, 0));
			expect(formatGarageStatDelta(track.id, 0)).toBe('Stock');
			expect(formatGarageStatDelta(track.id, 3)).not.toBe('Stock');
		}
		expect(computeKerbDrsCoolingBonus(1)).toBe(0);
		expect(computeKerbDrsCoolingBonus(10)).toBeGreaterThan(0);
		expect(getUtcDayKey(Date.UTC(2026, 11, 25, 16, 0, 0))).toBe('2026-12-25');
	});

	it('separates lap vs race-finish payouts, blocks early-abort finish farming, and rewards clean/podium/daily wins', () => {
		const aborted = computeKerbRunReward({
			kind: 'race-finish',
			medal: 'gold',
			aiDifficulty: 'ace',
			playerPosition: 1,
			completedLaps: 1,
			targetLaps: 3,
			wallHits: 0,
			isFirstWinOfDay: true
		});
		expect(aborted.xpDelta).toBe(0);
		expect(aborted.coinsDelta).toBe(0);

		const lapClean = computeKerbRunReward({
			kind: 'lap',
			medal: 'bronze',
			aiDifficulty: 'club',
			wallHits: 0
		});
		const lapDirty = computeKerbRunReward({
			kind: 'lap',
			medal: 'bronze',
			aiDifficulty: 'club',
			wallHits: 2
		});
		expect(lapClean.coinsDelta).toBeGreaterThan(lapDirty.coinsDelta);
		expect(lapClean.milestones).toContain('Clean Lap');

		const finishClubP4 = computeKerbRunReward({
			kind: 'race-finish',
			medal: 'none',
			aiDifficulty: 'club',
			playerPosition: 4,
			completedLaps: 3,
			targetLaps: 3,
			wallHits: 3
		});
		const finishAceP1CleanDaily = computeKerbRunReward({
			kind: 'race-finish',
			medal: 'gold',
			aiDifficulty: 'ace',
			playerPosition: 1,
			completedLaps: 3,
			targetLaps: 3,
			wallHits: 0,
			isFirstWinOfDay: true
		});
		expect(finishAceP1CleanDaily.xpDelta).toBeGreaterThan(finishClubP4.xpDelta * 2);
		expect(finishAceP1CleanDaily.coinsDelta).toBeGreaterThan(finishClubP4.coinsDelta * 2);
		expect(finishAceP1CleanDaily.milestones).toEqual([
			'Podium P1',
			'Clean Race',
			'First Win of Day'
		]);
		expect(finishAceP1CleanDaily.coinsDelta).toBeGreaterThan(lapClean.coinsDelta);
	});
});
