import { describe, expect, it } from 'vitest';
import {
	getSkyhookCourse,
	isSkyhookCourseId,
	SKYHOOK_COURSES
} from '#lib/games/skyhook/game/courses.js';
import {
	computeMinimumCourseDurationMs,
	computeSkyhookArcPoints,
	evaluateSkyhookMedal,
	formatSkyhookTime,
	isPlausibleCourseClearTime,
	selectBestAnchorCandidate
} from '#lib/games/skyhook/game/rules.js';
import {
	createDefaultSkyhookSave,
	createSkyhookScoreSubmission,
	extractSkyhookMetrics,
	mergeSkyhookSaves,
	parseSkyhookSave,
	recordSkyhookCourseClear,
	skyhookSaveDescriptor
} from '#lib/games/skyhook/progression/save.js';
import { skyhookServerPlugin } from '#lib/server/games/skyhook-plugin.js';

describe('Skyhook Pure Simulation, Progression & Server Plugin', () => {
	it('evaluates course par medals, selection priority, and plausible clear bounds', () => {
		const course = getSkyhookCourse('windmill-span');
		expect(SKYHOOK_COURSES).toHaveLength(3);
		expect(isSkyhookCourseId('windmill-span')).toBe(true);
		expect(isSkyhookCourseId('unknown')).toBe(false);
		expect(evaluateSkyhookMedal(6.8, course.parTimes)).toBe('gold');
		expect(evaluateSkyhookMedal(8.9, course.parTimes)).toBe('silver');
		expect(evaluateSkyhookMedal(12.2, course.parTimes)).toBe('bronze');
		expect(evaluateSkyhookMedal(25, course.parTimes)).toBe('none');
		expect(formatSkyhookTime(8.5)).toBe('8.50s');
		expect(computeSkyhookArcPoints('gold', 5)).toBe(325);

		const minMs = computeMinimumCourseDurationMs('windmill-span');
		expect(minMs).toBeGreaterThanOrEqual(2200);
		expect(isPlausibleCourseClearTime('windmill-span', 0.5)).toBe(false);
		expect(isPlausibleCourseClearTime('windmill-span', 9.2)).toBe(true);

		const pick = selectBestAnchorCandidate(course, 11, 8, 12);
		expect(pick?.anchor.id).toBe('w1');
	});

	it('merges local and cloud Skyhook saves without losing best times or medals', () => {
		const base = createDefaultSkyhookSave();
		const clearedLocal = recordSkyhookCourseClear(base, 'windmill-span', 8.4).save;
		const clearedCloud = recordSkyhookCourseClear(base, 'clockwork-viaduct', 8.2).save;

		const parsed = parseSkyhookSave({
			selectedCourseId: 'summit-relay',
			muted: true,
			records: clearedLocal.records
		});
		expect(parsed.selectedCourseId).toBe('summit-relay');
		expect(parsed.muted).toBe(true);

		const merged = mergeSkyhookSaves(clearedLocal, clearedCloud);
		expect(merged.records['windmill-span'].bestTimeSeconds).toBe(8.4);
		expect(merged.records['windmill-span'].medal).toBe('silver');
		expect(merged.records['clockwork-viaduct'].medal).toBe('gold');
		expect(skyhookSaveDescriptor.summarize(merged)).toContain('2 course clears');

		const metrics = extractSkyhookMetrics(merged);
		expect(metrics.bestScore).toBe('8.20s');
		expect(metrics.stars).toBe(5);
		expect(metrics.unlockedLevel).toBe(3);
		expect(metrics.plays).toBe(2);
	});

	it('validates Skyhook score bounds and global ranking contribution on the server', () => {
		const submission = createSkyhookScoreSubmission({
			courseId: 'windmill-span',
			timeSeconds: 7.0,
			hookChains: 5,
			runToken: 'tok_abc'
		});
		const accepted = skyhookServerPlugin.validateScore(submission);
		expect(accepted).not.toBeNull();
		expect(accepted?.formattedValue).toBe('7.00s');
		expect(accepted?.pointsEarned).toBe(120);

		const impossibleSpeed = skyhookServerPlugin.validateScore({
			boardKey: 'windmill-span',
			value: 400,
			meta: { courseId: 'windmill-span', hookChains: 1 }
		});
		expect(impossibleSpeed).toBeNull();

		const ranking = skyhookServerPlugin.computeRankingContribution([
			{
				gameSlug: 'skyhook',
				boardKey: 'windmill-span',
				userId: 'u1',
				handle: 'pilot',
				direction: 'asc',
				value: 7000,
				sortKey: 7000,
				formattedValue: '7.00s',
				pointsEarned: 120,
				meta: { courseId: 'windmill-span', medal: 'gold', hookChains: 5 },
				updatedAt: new Date()
			}
		]);
		expect(ranking).toEqual({
			arcadePoints: 135,
			goldMedals: 1,
			silverMedals: 0,
			bronzeMedals: 0
		});
	});
});
