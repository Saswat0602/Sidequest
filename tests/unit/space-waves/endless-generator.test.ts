import { describe, expect, it } from 'vitest';
import {
	ENDLESS_DESPAWN_MARGIN,
	ENDLESS_GAP_MIN_BLOCKS,
	EndlessGenerator,
	isReachableTransition,
	selectTierForMeters
} from '#lib/games/space-waves/game/endless-generator.js';
import type { EndlessChunkDef } from '#lib/games/space-waves/game/types.js';
import chunksRaw from '#lib/games/space-waves/levels/endless-chunks.json';

const chunks = chunksRaw as readonly EndlessChunkDef[];

describe('Space Waves Endless Reachability-Cone generator', () => {
	it('ships 40 modular chunks spanning tiers 1 through 4', () => {
		expect(chunks.length).toBe(40);
		for (const tier of [1, 2, 3, 4] as const) {
			expect(chunks.filter((c) => c.tier === tier).length).toBe(10);
		}
		for (const c of chunks) {
			expect(c.widthBlocks).toBeGreaterThanOrEqual(16);
			expect(c.widthBlocks).toBeLessThanOrEqual(32);
			expect(c.entryHalfGap).toBeGreaterThanOrEqual(1.0);
			expect(c.exitHalfGap).toBeGreaterThanOrEqual(1.0);
		}
	});

	it('maintains Reachability Cone invariant across 200 stitched transitions', () => {
		const gen = new EndlessGenerator(chunks, 12345);
		let prev: EndlessChunkDef | null = null;
		let prevEndX = 0;

		for (let step = 0; step < 200; step += 1) {
			const camX = step * 18;
			gen.update(camX);
			const active = gen.getActive();
			expect(active.length).toBeGreaterThanOrEqual(3);
			expect(active[0].worldEndX).toBeGreaterThanOrEqual(camX - ENDLESS_DESPAWN_MARGIN);

			for (const entry of active) {
				if (entry.worldStartX <= prevEndX) continue;
				if (prev) {
					const gap = entry.worldStartX - prevEndX;
					expect(gap).toBeGreaterThanOrEqual(ENDLESS_GAP_MIN_BLOCKS - 1e-6);
					expect(isReachableTransition(prev, entry.chunk, gap)).toBe(true);
				}
				prev = entry.chunk;
				prevEndX = entry.worldEndX;
			}
		}
	});

	it('escalates difficulty tiers monotonically with distance bands', () => {
		expect(selectTierForMeters(50, 0.5)).toBe(1);
		expect(selectTierForMeters(220, 0.5)).toBe(2);
		expect(selectTierForMeters(450, 0.7)).toBe(3);
		expect(selectTierForMeters(700, 0.9)).toBe(4);
	});
});
