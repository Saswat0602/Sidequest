import { describe, expect, it } from 'vitest';
import { RACE_RIVAL_COUNT, RaceAiDirector } from '#lib/games/space-waves/game/race-ai.js';
import type { LevelDef } from '#lib/games/space-waves/game/types.js';

const RACE_LEVEL: LevelDef = {
	id: 'race-test',
	worldId: 'world1',
	index: 1,
	name: 'Race Test',
	difficulty: 'yellow',
	speedTier: 1.0,
	waveMode: 'normal',
	allowSafeSlide: true,
	bpm: 128,
	musicTrackId: 'bgm',
	lengthBlocks: 180,
	spawnY: 6.0,
	obstacles: [],
	raceCenterline: [
		{ x: 0, y: 6.0 },
		{ x: 60, y: 8.5 },
		{ x: 120, y: 3.5 },
		{ x: 180, y: 6.0 }
	]
};

describe('Space Waves Race AI ghost rivals', () => {
	it('is deterministic per seed across 5 non-colliding rivals', () => {
		const a = new RaceAiDirector();
		const b = new RaceAiDirector();
		a.reset(RACE_LEVEL, 99);
		b.reset(RACE_LEVEL, 99);
		expect(a.ghosts.length).toBe(RACE_RIVAL_COUNT);

		for (let i = 0; i < 600; i += 1) {
			a.step(1 / 240, i * 0.04);
			b.step(1 / 240, i * 0.04);
		}
		for (let i = 0; i < RACE_RIVAL_COUNT; i += 1) {
			expect(a.ghosts[i].x).toBe(b.ghosts[i].x);
			expect(a.ghosts[i].y).toBe(b.ghosts[i].y);
			expect(a.ghosts[i].alive).toBe(b.ghosts[i].alive);
			expect(a.ghosts[i].deadband).toBeGreaterThanOrEqual(0.26);
			expect(a.ghosts[i].deadband).toBeLessThanOrEqual(0.45);
			expect(a.ghosts[i].survivalRoll).toBeGreaterThanOrEqual(0.62);
			expect(a.ghosts[i].survivalRoll).toBeLessThanOrEqual(0.8);
		}
		expect(a.progressOut.length).toBe(6);

		const hard = new RaceAiDirector();
		hard.reset(RACE_LEVEL, 99, 'hard');
		for (let i = 0; i < RACE_RIVAL_COUNT; i += 1) {
			expect(hard.ghosts[i].deadband).toBeGreaterThanOrEqual(0.12);
			expect(hard.ghosts[i].deadband).toBeLessThanOrEqual(0.24);
			expect(hard.ghosts[i].survivalRoll).toBeGreaterThanOrEqual(0.85);
			expect(hard.ghosts[i].survivalRoll).toBeLessThanOrEqual(0.96);
		}
	});

	it('clamps progress cleanly in [0, 1] through finish line', () => {
		const dir = new RaceAiDirector();
		dir.reset(RACE_LEVEL, 7);
		for (let i = 0; i < 5000; i += 1) {
			dir.step(1 / 240, 190);
		}
		for (const p of dir.progressOut) {
			expect(p).toBeGreaterThanOrEqual(0);
			expect(p).toBeLessThanOrEqual(1);
		}
	});
});
