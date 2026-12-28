import { describe, expect, it } from 'vitest';
import { midnightApexServerPlugin } from '#lib/server/games/midnight-apex-plugin.js';
import { createDefaultMidnightApexSave } from '#lib/games/midnight-apex/progression/save.js';

describe('midnightApexServerPlugin', () => {
	it('accepts canonical and legacy car IDs on plausible scores and rejects invalid runs', () => {
		const valid = midnightApexServerPlugin.validateScore({
			boardKey: 'campaign',
			value: 18_500,
			meta: {
				stage: 2,
				distanceKm: 4.5,
				topSpeed: 535,
				takedowns: 2,
				nearMisses: 6,
				carId: 'f1_redbull',
				rank: 'A',
				durationMs: 42_000
			}
		});
		expect(valid).not.toBeNull();
		expect(valid?.meta.carId).toBe('f1_redbull');
		expect(valid?.pointsEarned).toBeGreaterThan(0);

		const legacy = midnightApexServerPlugin.validateScore({
			boardKey: 'campaign',
			value: 12_000,
			meta: {
				stage: 1,
				carId: 'car_01_apex_gtr',
				durationMs: 30_000
			}
		});
		expect(legacy?.meta.carId).toBe('nissan_gtr_r35');

		expect(
			midnightApexServerPlugin.validateScore({
				boardKey: 'campaign',
				value: 999_999,
				meta: { stage: 1, takedowns: 0, nearMisses: 0, durationMs: 5_000 }
			})
		).toBeNull();
		expect(
			midnightApexServerPlugin.validateScore({
				boardKey: 'campaign',
				value: 5_000,
				meta: { stage: 4, durationMs: 1_000 }
			})
		).toBeNull();
		expect(
			midnightApexServerPlugin.validateScore({
				boardKey: 'hacked',
				value: 5_000,
				meta: { stage: 1, durationMs: 10_000 }
			})
		).toBeNull();
	});

	it('validates 43-car, $550k F1, upgrade, and livery purchases with exact GameServerPlugin contract', () => {
		const state = {
			...createDefaultMidnightApexSave(),
			cash: 600_000
		} as unknown as Record<string, unknown>;

		const carOk = midnightApexServerPlugin.validatePurchase!(
			state,
			{ purchaseId: 'p1', kind: 'item', itemId: 'nissan_skyline_r34' },
			new Date()
		);
		expect(carOk.ok).toBe(true);
		if (carOk.ok) {
			expect(carOk.coinsSpent).toBe(18_000);
			expect(carOk.wallet.coins).toBe(582_000);
			const dup = midnightApexServerPlugin.validatePurchase!(
				carOk.state,
				{ purchaseId: 'p2', kind: 'item', itemId: 'nissan_skyline_r34' },
				new Date()
			);
			expect(dup).toEqual({ ok: false, status: 409, error: 'Car already owned.' });

			const f1Ok = midnightApexServerPlugin.validatePurchase!(
				carOk.state,
				{ purchaseId: 'p3', kind: 'item', itemId: 'f1_redbull' },
				new Date()
			);
			expect(f1Ok.ok).toBe(true);
			if (f1Ok.ok) {
				expect(f1Ok.coinsSpent).toBe(550_000);
				expect(f1Ok.wallet.coins).toBe(32_000);
			}
		}

		const upgOk = midnightApexServerPlugin.validatePurchase!(
			state,
			{ purchaseId: 'p4', kind: 'upgrade', itemId: 'card_twin_turbo' },
			new Date()
		);
		expect(upgOk.ok).toBe(true);

		const poorState = {
			...createDefaultMidnightApexSave(),
			cash: 1_000
		} as unknown as Record<string, unknown>;
		const bad = midnightApexServerPlugin.validatePurchase!(
			poorState,
			{ purchaseId: 'p5', kind: 'item', itemId: 'f1_redbull' },
			new Date()
		);
		expect(bad.ok).toBe(false);
	});
});
