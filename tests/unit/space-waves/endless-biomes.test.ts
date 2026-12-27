import { describe, expect, it } from 'vitest';
import { SPEED_TIERS } from '#lib/games/space-waves/game/constants.js';
import type { LevelDef } from '#lib/games/space-waves/game/types.js';
import { WaveSimulation } from '#lib/games/space-waves/game/wave-physics.js';
import {
	getEndlessBiomeId,
	getEndlessBiomeLabel,
	getEndlessSpeedMultiplier
} from '#lib/games/space-waves/renderer/endless-stream.js';

const BASE_LEVEL: LevelDef = {
	id: 'endless-biome-test',
	worldId: 'world1',
	index: 0,
	name: 'Endless Test',
	difficulty: 'green',
	speedTier: 1.0,
	waveMode: 'normal',
	allowSafeSlide: true,
	bpm: 128,
	musicTrackId: 'bgm',
	lengthBlocks: 999_999,
	spawnY: 6,
	obstacles: []
};

describe('Endless biome transitions & speed scaling', () => {
	it('switches biome IDs and labels at 150m, 350m, and 600m', () => {
		expect(getEndlessBiomeId(0)).toBe('deep-space');
		expect(getEndlessBiomeId(149)).toBe('deep-space');
		expect(getEndlessBiomeId(150)).toBe('neon-grid');
		expect(getEndlessBiomeLabel('neon-grid')).toBe('Neon Grid');
		expect(getEndlessBiomeId(349)).toBe('neon-grid');
		expect(getEndlessBiomeId(350)).toBe('lava-core');
		expect(getEndlessBiomeLabel('lava-core')).toBe('Lava Core');
		expect(getEndlessBiomeId(599)).toBe('lava-core');
		expect(getEndlessBiomeId(600)).toBe('singularity');
		expect(getEndlessBiomeLabel('singularity')).toBe('Singularity');
	});

	it('ramps speed smoothly from 1.0x up to capped 1.25x and resets on loadLevel', () => {
		expect(getEndlessSpeedMultiplier(-20)).toBe(1.0);
		expect(getEndlessSpeedMultiplier(0)).toBe(1.0);
		expect(getEndlessSpeedMultiplier(300)).toBeCloseTo(1.125, 4);
		expect(getEndlessSpeedMultiplier(600)).toBe(1.25);
		expect(getEndlessSpeedMultiplier(5000)).toBe(1.25);

		const sim = new WaveSimulation();
		sim.loadLevel(BASE_LEVEL, true);
		expect(sim.getSpeed()).toBeCloseTo(SPEED_TIERS[1.0], 4);
		sim.setSpeedMultiplier(1.25);
		expect(sim.getSpeed()).toBeCloseTo(SPEED_TIERS[1.0] * 1.25, 4);
		// Clamps extremes safely
		sim.setSpeedMultiplier(9.0);
		expect(sim.getSpeed()).toBeCloseTo(SPEED_TIERS[1.0] * 1.35, 4);
		// Resets back to base speed on fresh loadLevel
		sim.loadLevel(BASE_LEVEL, true);
		expect(sim.getSpeed()).toBeCloseTo(SPEED_TIERS[1.0], 4);
	});
});
