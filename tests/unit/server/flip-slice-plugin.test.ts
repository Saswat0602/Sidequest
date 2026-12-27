import { describe, expect, it } from 'vitest';
import { flipSliceServerPlugin } from '#lib/server/games/flip-slice-plugin.js';

describe('flipSliceServerPlugin anti-cheat and purchase validation', () => {
	it('accepts legitimate scores and rejects forged multiplier ceilings or short durations', () => {
		const ok = flipSliceServerPlugin.validateScore({
			boardKey: 'campaign',
			value: 14_500,
			meta: {
				stage: 2,
				slices: 10,
				maxCombo: 6,
				gateMultiplier: 5,
				finishMultiplier: 5,
				durationMs: 12_000,
				blade: 'cyber_katana'
			}
		});
		expect(ok?.value).toBe(14_500);
		expect(ok?.meta.medal).toBe('silver');

		expect(
			flipSliceServerPlugin.validateScore({
				boardKey: 'bad-board',
				value: 100
			})
		).toBeNull();

		// Too fast
		expect(
			flipSliceServerPlugin.validateScore({
				boardKey: 'campaign',
				value: 500,
				meta: { stage: 5, slices: 3, durationMs: 800 }
			})
		).toBeNull();

		// Impossible score with 0 slices in 3s
		expect(
			flipSliceServerPlugin.validateScore({
				boardKey: 'endless',
				value: 999_999,
				meta: { stage: 1, slices: 0, gateMultiplier: 1, finishMultiplier: 1, durationMs: 3_000 }
			})
		).toBeNull();
	});

	it('validates server-side blade purchases using coin balance', () => {
		const state: Record<string, unknown> = {
			schemaVersion: 1,
			coins: 300,
			highestStage: 1,
			bestScore: 5_000,
			totalRuns: 3,
			equippedBlade: 'tactical_tanto',
			unlockedBlades: ['tactical_tanto']
		};
		const bought = flipSliceServerPlugin.validatePurchase?.(
			state,
			{ kind: 'item', itemId: 'twin_sai_kunai', purchaseId: 'pur-1' },
			new Date('2026-12-28T00:00:00Z')
		);
		expect(bought?.ok).toBe(true);
		if (bought && bought.ok) {
			expect(bought.coinsSpent).toBe(250);
			expect(bought.state.coins).toBe(50);
			expect(bought.state.equippedBlade).toBe('twin_sai_kunai');
		}
		const denied = flipSliceServerPlugin.validatePurchase?.(
			state,
			{ kind: 'item', itemId: 'solar_greatsword', purchaseId: 'pur-2' },
			new Date('2026-12-28T00:00:00Z')
		);
		expect(denied?.ok).toBe(false);
	});
});
