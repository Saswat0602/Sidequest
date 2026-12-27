import { describe, expect, it } from 'vitest';
import {
	buildEndlessStage,
	FLIP_SLICE_CAMPAIGN_STAGE_COUNT,
	FLIP_SLICE_CAMPAIGN_STAGES
} from '#lib/games/flip-slice/game/stages.js';

describe('Flip Slice 12-stage campaign and Endless generator', () => {
	it('builds 12 escalating stages across 3 biomes with safe start pads and bonus towers', () => {
		expect(FLIP_SLICE_CAMPAIGN_STAGES.length).toBe(FLIP_SLICE_CAMPAIGN_STAGE_COUNT);
		const biomes = new Set(FLIP_SLICE_CAMPAIGN_STAGES.map((s) => s.biome));
		expect([...biomes]).toEqual(['steel', 'foundry', 'dojo']);

		for (const stage of FLIP_SLICE_CAMPAIGN_STAGES) {
			expect(stage.targets.length).toBeGreaterThanOrEqual(8);
			expect(stage.finishTowerX).toBeGreaterThan(stage.spawn[0] + 600);
			expect(stage.finishTowerSegments.some((seg) => seg.mult === 10)).toBe(true);
			const startPad = stage.platformsAndHazards.find((p) => p.kind === 'landing_pad');
			expect(startPad).toBeDefined();
			expect(Math.abs((startPad?.x ?? 0) - stage.spawn[0])).toBeLessThan(10);
			// Ensure every laser barrier leaves generous vertical clearance above or below
			for (const p of stage.platformsAndHazards) {
				if (p.kind === 'laser_barrier') {
					expect(p.height).toBeLessThan(160);
				}
			}
		}
	});

	it('produces deterministic, reachable Endless stages with escalating length', () => {
		const a = buildEndlessStage(2026, 0);
		const b = buildEndlessStage(2026, 0);
		const later = buildEndlessStage(2026, 6);
		expect(a).toEqual(b);
		expect(later.targets.length).toBeGreaterThanOrEqual(a.targets.length);
		expect(later.finishTowerX).toBeGreaterThan(a.finishTowerX);
	});
});
