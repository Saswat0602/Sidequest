import { describe, expect, it } from 'vitest';
import { lintLevel } from '#lib/games/space-waves/game/level-linter.js';
import type { LevelDef } from '#lib/games/space-waves/game/types.js';
import { loadWorldLevels } from '#lib/games/space-waves/levels/level-loader.js';

describe('Space Waves Classic level packs lint gate', () => {
	it('loads and lints all 35 Classic levels across Worlds 1–3 and Special', async () => {
		const w1 = await loadWorldLevels('world1');
		const w2 = await loadWorldLevels('world2');
		const w3 = await loadWorldLevels('world3');
		const sp = await loadWorldLevels('special');
		expect(w1.length).toBe(10);
		expect(w2.length).toBe(10);
		expect(w3.length).toBe(10);
		expect(sp.length).toBe(5);

		const all: LevelDef[] = [...w1, ...w2, ...w3, ...sp];
		expect(all.length).toBe(35);
		for (const level of all) {
			const report = lintLevel(level);
			expect(report.ok, `${level.id} failed lint: ${JSON.stringify(report.issues)}`).toBe(true);
		}
		for (const level of w3) {
			expect(level.allowSafeSlide, `${level.id} must disable safe sliding`).toBe(false);
		}
		expect(w2[w2.length - 1].difficulty).toBe('purple');
		expect(sp[sp.length - 1].difficulty).toBe('purple');
	});
});
