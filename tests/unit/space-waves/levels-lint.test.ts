import { describe, expect, it } from 'vitest';
import { lintLevel } from '#lib/games/space-waves/game/level-linter.js';
import type { LevelDef } from '#lib/games/space-waves/game/types.js';
import { loadWorldLevels } from '#lib/games/space-waves/levels/level-loader.js';

describe('Space Waves Classic level packs lint gate', () => {
	it('loads and lints World 1 (10 levels) and World 2 (10 levels)', async () => {
		const w1 = await loadWorldLevels('world1');
		const w2 = await loadWorldLevels('world2');
		expect(w1.length).toBe(10);
		expect(w2.length).toBe(10);

		const all: LevelDef[] = [...w1, ...w2];
		for (const level of all) {
			const report = lintLevel(level);
			expect(report.ok, `${level.id} failed lint: ${JSON.stringify(report.issues)}`).toBe(true);
		}
		expect(w2[w2.length - 1].difficulty).toBe('purple');
	});
});
