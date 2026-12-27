import { describe, expect, it } from 'vitest';
import { ricochetBreakerServerPlugin } from '#lib/server/games/ricochet-breaker-plugin.js';

describe('ricochetBreakerServerPlugin', () => {
	it('accepts valid Endless runs and computes min duration', () => {
		const valid = ricochetBreakerServerPlugin.validateScore({
			boardKey: 'endless',
			value: 420,
			meta: { turn: 12, maxBalls: 16, bricksBroken: 22 }
		});
		expect(valid).not.toBeNull();
		expect(valid?.meta.medal).toBe('bronze');
		expect(ricochetBreakerServerPlugin.getMinRunDurationMs?.(valid!)).toBeGreaterThanOrEqual(
			11 * 800
		);
	});

	it('rejects unknown boards, impossible ball counts, and inflated scores', () => {
		expect(
			ricochetBreakerServerPlugin.validateScore({
				boardKey: 'classic',
				value: 100,
				meta: { turn: 5 }
			})
		).toBeNull();
		expect(
			ricochetBreakerServerPlugin.validateScore({
				boardKey: 'endless',
				value: 100,
				meta: { turn: 3, maxBalls: 200 }
			})
		).toBeNull();
		expect(
			ricochetBreakerServerPlugin.validateScore({
				boardKey: 'endless',
				value: 999999,
				meta: { turn: 2 }
			})
		).toBeNull();
	});

	it('merges state monotonically', () => {
		const merged = ricochetBreakerServerPlugin.mergeStates(
			{ bestTurn: 20, bestScore: 600, bestMaxBalls: 22 },
			{ bestTurn: 14, bestScore: 950, bestMaxBalls: 18 }
		);
		expect(merged.state.bestTurn).toBe(20);
		expect(merged.state.bestScore).toBe(950);
		expect(merged.state.bestMaxBalls).toBe(22);
	});
});
