import { describe, expect, it } from 'vitest';
import {
	computeXpForRun,
	detectLevelUpUnlocks,
	getRaceDifficultyParams,
	levelFromXp,
	SW_LEVEL_MILESTONES,
	SW_MAX_PLAYER_LEVEL,
	xpForLevel
} from '#lib/games/space-waves/progression/leveling.js';

describe('Space Waves v2 XP & Level-Up Progression', () => {
	it('builds a strictly monotonic XP curve capped at Lv.30', () => {
		expect(xpForLevel(1)).toBe(0);
		let prev = 0;
		for (let lv = 2; lv <= SW_MAX_PLAYER_LEVEL; lv += 1) {
			const req = xpForLevel(lv);
			expect(req).toBeGreaterThan(prev);
			prev = req;
		}
		expect(levelFromXp(-100).level).toBe(1);
		expect(levelFromXp(Number.NaN).level).toBe(1);
		expect(levelFromXp(0)).toMatchObject({ level: 1, currentLevelXp: 0, progress01: 0 });
		expect(levelFromXp(xpForLevel(2)).level).toBe(2);
		expect(levelFromXp(xpForLevel(30) + 9999)).toMatchObject({
			level: 30,
			isMaxLevel: true,
			progress01: 1
		});
	});

	it('awards scaled XP for Classic/Endless/Race and strictly 0 XP for Practice', () => {
		expect(
			computeXpForRun({
				mode: 'practice',
				difficulty: 'red',
				progressPct: 100,
				meters: 0,
				diamondsPicked: 5,
				won: true
			})
		).toBe(0);

		const greenClear = computeXpForRun({
			mode: 'classic',
			difficulty: 'green',
			progressPct: 100,
			meters: 0,
			diamondsPicked: 2,
			starCoinsPicked: 1,
			won: true,
			isNewPb: true
		});
		const redClear = computeXpForRun({
			mode: 'classic',
			difficulty: 'red',
			progressPct: 100,
			meters: 0,
			diamondsPicked: 2,
			starCoinsPicked: 1,
			won: true,
			isNewPb: true
		});
		expect(greenClear).toBeGreaterThan(150);
		expect(redClear).toBeGreaterThan(greenClear);

		const endlessXp = computeXpForRun({
			mode: 'endless',
			difficulty: 'green',
			progressPct: 0,
			meters: 200,
			diamondsPicked: 3,
			won: false
		});
		expect(endlessXp).toBeGreaterThan(100);

		const raceEasy = computeXpForRun({
			mode: 'race',
			difficulty: 'yellow',
			progressPct: 100,
			meters: 0,
			diamondsPicked: 0,
			won: true,
			racePlace: 1,
			raceDifficulty: 'easy'
		});
		const raceHard = computeXpForRun({
			mode: 'race',
			difficulty: 'yellow',
			progressPct: 100,
			meters: 0,
			diamondsPicked: 0,
			won: true,
			racePlace: 1,
			raceDifficulty: 'hard'
		});
		expect(raceHard).toBeGreaterThan(raceEasy);
	});

	it('detects deterministic milestone unlocks on level-up', () => {
		expect(detectLevelUpUnlocks(3, 3)).toEqual([]);
		const unlocks = detectLevelUpUnlocks(1, 5);
		expect(unlocks.map((u) => u.itemId)).toEqual(['cobalt', 'dashed', 'dart']);
		const uniqueKeys = new Set(SW_LEVEL_MILESTONES.map((m) => `${m.category}:${m.itemId}`));
		expect(uniqueKeys.size).toBe(SW_LEVEL_MILESTONES.length);
	});

	it('tightens Race AI parameters monotonically from easy -> hard', () => {
		const easy = getRaceDifficultyParams('easy');
		const med = getRaceDifficultyParams('medium');
		const hard = getRaceDifficultyParams('hard');
		expect(hard.maxDeadband).toBeLessThan(med.maxDeadband);
		expect(med.maxDeadband).toBeLessThan(easy.maxDeadband);
		expect(hard.minSurvival).toBeGreaterThan(med.minSurvival);
		expect(med.minSurvival).toBeGreaterThan(easy.minSurvival);
	});
});
