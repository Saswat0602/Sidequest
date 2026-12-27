import { describe, expect, it } from 'vitest';
import {
	createDefaultRicochetSave,
	extractRicochetMetrics,
	mergeRicochetSaves,
	parseRicochetSave
} from '#lib/games/ricochet-breaker/progression/save.js';

describe('Ricochet Breaker save descriptor', () => {
	it('recovers cleanly from invalid data and merges monotonically', () => {
		expect(parseRicochetSave(null)).toEqual(createDefaultRicochetSave());
		const sanitized = parseRicochetSave({ bestTurn: 99999, bestMaxBalls: 1 });
		expect(sanitized.bestTurn).toBe(1000);
		expect(sanitized.bestMaxBalls).toBe(5);

		const merged = mergeRicochetSaves(
			{ ...createDefaultRicochetSave(), bestTurn: 24, bestScore: 800, totalGames: 4 },
			{
				...createDefaultRicochetSave(),
				bestTurn: 18,
				bestScore: 1200,
				bestMaxBalls: 25,
				totalGames: 7
			}
		);
		expect(merged.bestTurn).toBe(24);
		expect(merged.bestScore).toBe(1200);
		expect(merged.bestMaxBalls).toBe(25);
		expect(extractRicochetMetrics(merged).stars).toBe(2);
	});
});
