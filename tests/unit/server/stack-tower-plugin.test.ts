import { describe, expect, it } from 'vitest';
import { stackTowerServerPlugin } from '#lib/server/games/stack-tower-plugin.js';

describe('stackTowerServerPlugin', () => {
	it('accepts realistic Classic and Rush scores and enforces min duration', () => {
		const valid = stackTowerServerPlugin.validateScore({
			boardKey: 'classic',
			value: 250,
			meta: { height: 15, maxCombo: 4, perfectCount: 5 }
		});
		expect(valid).not.toBeNull();
		expect(valid?.meta.medal).toBe('bronze');
		expect(stackTowerServerPlugin.getMinRunDurationMs?.(valid!)).toBeGreaterThanOrEqual(15 * 220);

		const rush = stackTowerServerPlugin.validateScore({
			boardKey: 'rush',
			value: 1200,
			meta: { height: 26, maxCombo: 8, perfectCount: 12 }
		});
		expect(rush?.meta.medal).toBe('silver');
	});

	it('rejects impossible scores, unknown boards, and out-of-range heights', () => {
		expect(
			stackTowerServerPlugin.validateScore({ boardKey: 'endless', value: 100, meta: { height: 5 } })
		).toBeNull();
		expect(
			stackTowerServerPlugin.validateScore({
				boardKey: 'classic',
				value: 99999,
				meta: { height: 5 }
			})
		).toBeNull();
		expect(
			stackTowerServerPlugin.validateScore({
				boardKey: 'classic',
				value: 100,
				meta: { height: 5000 }
			})
		).toBeNull();
	});

	it('validates and monotonically merges saves', () => {
		const merged = stackTowerServerPlugin.mergeStates(
			{ bestHeightClassic: 12, bestScoreClassic: 300, totalGames: 2 },
			{ bestHeightClassic: 22, bestScoreClassic: 180, totalGames: 5 }
		);
		expect(merged.state.bestHeightClassic).toBe(22);
		expect(merged.state.bestScoreClassic).toBe(300);
		expect(merged.state.totalGames).toBe(5);
	});
});
