import { describe, expect, it } from 'vitest';
import { midnightApexServerPlugin } from '#lib/server/games/midnight-apex-plugin.js';
import { createDefaultMidnightApexSave } from '#lib/games/midnight-apex/progression/save.js';

describe('midnightApexServerPlugin', () => {
	it('accepts plausible ranked scores and rejects forged speeds, boards, or too-fast runs', () => {
		const valid = midnightApexServerPlugin.validateScore({
			boardKey: 'campaign',
			value: 18_500,
			meta: {
				stage: 2,
				distanceKm: 4.5,
				topSpeed: 390,
				takedowns: 2,
				nearMisses: 6,
				carId: 'car_01_apex_gtr',
				rank: 'A',
				durationMs: 42_000
			}
		});
		expect(valid).not.toBeNull();
		expect(valid?.pointsEarned).toBeGreaterThan(0);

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

	it('validates car, upgrade, and livery purchases with exact GameServerPlugin response contract', () => {
		const state = {
			...createDefaultMidnightApexSave(),
			cash: 10_000,
			highestStageCleared: 2
		} as unknown as Record<string, unknown>;

		const carOk = midnightApexServerPlugin.validatePurchase!(
			state,
			{ purchaseId: 'p1', kind: 'item', itemId: 'car_02_silvia_s15' },
			new Date()
		);
		expect(carOk.ok).toBe(true);
		if (carOk.ok) {
			expect(carOk.coinsSpent).toBe(4500);
			expect(carOk.wallet.coins).toBe(5500);
			const dup = midnightApexServerPlugin.validatePurchase!(
				carOk.state,
				{ purchaseId: 'p2', kind: 'item', itemId: 'car_02_silvia_s15' },
				new Date()
			);
			expect(dup).toEqual({ ok: false, status: 409, error: 'Car already owned.' });
		}

		const upgOk = midnightApexServerPlugin.validatePurchase!(
			state,
			{ purchaseId: 'p3', kind: 'upgrade', itemId: 'card_twin_turbo' },
			new Date()
		);
		expect(upgOk.ok).toBe(true);

		const bad = midnightApexServerPlugin.validatePurchase!(
			state,
			{ purchaseId: 'p4', kind: 'item', itemId: 'car_10_omega_apex' },
			new Date()
		);
		expect(bad.ok).toBe(false);
	});
});
