import { describe, expect, it } from 'vitest';
import { computeAccuracyPct, evaluateNebulaRankGrade } from '#lib/games/nebula-dash/game/rules.js';
import {
	createDefaultNebulaSave,
	createNebulaScoreSubmission,
	extractNebulaMetrics,
	mergeNebulaSaves,
	nebulaSaveDescriptor,
	parseNebulaSave,
	recordNebulaRun
} from '#lib/games/nebula-dash/progression/save.js';

describe('Nebula Dash save descriptor, monotonic merge & replay submission', () => {
	it('sanitizes corrupt payloads and merges difficulty records monotonically', () => {
		expect(parseNebulaSave(null)).toEqual(createDefaultNebulaSave());
		expect(
			parseNebulaSave({ selectedShipId: 'bogus', records: { ace: { bestScore: -99 } } })
		).toEqual(createDefaultNebulaSave());

		const local = recordNebulaRun(createDefaultNebulaSave(), {
			difficulty: 'ace',
			startShip: 'valkyrie',
			score: 42_500,
			sectorReached: 4,
			kills: 95,
			elitesDestroyed: 12,
			bossesDefeated: 1,
			maxCombo: 4.2,
			durationMs: 110_000,
			victory: false
		});
		expect(local.isNewBest).toBe(true);
		expect(local.medal).toBe('silver');

		const cloud = recordNebulaRun(createDefaultNebulaSave(), {
			difficulty: 'nightmare',
			startShip: 'spectre',
			score: 145_000,
			sectorReached: 6,
			kills: 210,
			elitesDestroyed: 30,
			bossesDefeated: 3,
			maxCombo: 6.0,
			durationMs: 280_000,
			victory: true
		}).save;

		const merged = mergeNebulaSaves(local.save, cloud);
		expect(merged.records.ace.bestScore).toBe(42_500);
		expect(merged.records.nightmare.bestScore).toBe(145_000);
		expect(merged.records.nightmare.medal).toBe('gold');
		expect(merged.records.nightmare.victories).toBe(1);

		const metrics = extractNebulaMetrics(merged);
		expect(metrics.bestScore).toBe('145,000');
		expect(metrics.stars).toBe(3);
		expect(metrics.unlockedLevel).toBe(6);
		expect(metrics.plays).toBe(2);
		expect(nebulaSaveDescriptor.summarize(merged)).toContain('145,000');
	});

	it('builds compact 7-int replay digests bound to difficulty boardKey', () => {
		const sub = createNebulaScoreSubmission(
			{
				difficulty: 'nightmare',
				startShip: 'titan',
				score: 52_000,
				sectorReached: 3,
				kills: 80,
				elitesDestroyed: 15,
				bossesDefeated: 1,
				maxCombo: 3.6,
				durationMs: 72_000,
				victory: false
			},
			'tok-123'
		);
		expect(sub.boardKey).toBe('nightmare');
		expect(sub.direction).toBe('desc');
		expect(sub.runToken).toBe('tok-123');
		expect(sub.replay).toEqual([2, 1, 72_000, 3, 80, 1, 36]);
		expect(sub.meta?.medal).toBe('bronze');
	});

	it('computes accuracy % and deterministic S/A/B/C rank grades', () => {
		expect(computeAccuracyPct(0, 0)).toBe(0);
		expect(computeAccuracyPct(100, 72)).toBe(72);
		expect(computeAccuracyPct(50, 80)).toBe(100);
		expect(evaluateNebulaRankGrade(80, 4.5, 0)).toBe('S');
		expect(evaluateNebulaRankGrade(65, 3.0, 1)).toBe('A');
		expect(evaluateNebulaRankGrade(55, 2.5, 3)).toBe('B');
		expect(evaluateNebulaRankGrade(20, 1.0, 5)).toBe('C');
	});

	it('persists and merges bestRank monotonically across local and cloud saves', () => {
		const a = recordNebulaRun(createDefaultNebulaSave(), {
			difficulty: 'ace',
			startShip: 'valkyrie',
			score: 12_000,
			sectorReached: 2,
			kills: 20,
			elitesDestroyed: 2,
			bossesDefeated: 0,
			maxCombo: 2.0,
			durationMs: 25_000,
			victory: false,
			rankGrade: 'B'
		}).save;
		const b = recordNebulaRun(a, {
			difficulty: 'ace',
			startShip: 'valkyrie',
			score: 25_000,
			sectorReached: 3,
			kills: 40,
			elitesDestroyed: 4,
			bossesDefeated: 1,
			maxCombo: 4.5,
			durationMs: 50_000,
			victory: false,
			rankGrade: 'S'
		}).save;
		const c = recordNebulaRun(b, {
			difficulty: 'ace',
			startShip: 'valkyrie',
			score: 9_000,
			sectorReached: 1,
			kills: 10,
			elitesDestroyed: 0,
			bossesDefeated: 0,
			maxCombo: 1.5,
			durationMs: 20_000,
			victory: false,
			rankGrade: 'C'
		}).save;
		expect(c.records.ace.bestRank).toBe('S');
		expect(parseNebulaSave(c).records.ace.bestRank).toBe('S');
		expect(mergeNebulaSaves(a, c).records.ace.bestRank).toBe('S');
	});
});
