import { describe, expect, it } from 'vitest';
import {
	createDefaultShooterSave,
	createShooterScoreSubmission,
	extractShooterMetrics,
	mergeShooterSaves,
	parseShooterSave,
	recordShooterRun,
	shooterSaveDescriptor
} from '#lib/games/shooter/progression/save.js';

describe('Shooter progression save & score builder', () => {
	it('sanitizes invalid payloads and merges arena records monotonically', () => {
		const corrupt = parseShooterSave({
			selectedArenaId: 'unknown',
			selectedWeaponId: 'bazooka',
			muted: 'yes',
			records: { warehouse: { bestScore: -999, bestWave: 999, runs: 'bad' } }
		});
		expect(corrupt.selectedArenaId).toBe('warehouse');
		expect(corrupt.selectedWeaponId).toBe('pistol');
		expect(corrupt.muted).toBe(false);
		expect(corrupt.records.warehouse.bestScore).toBe(0);
		expect(corrupt.records.warehouse.bestWave).toBe(200);
		expect(corrupt.records.reactor.runs).toBe(0);
		const expanded = parseShooterSave({
			selectedArenaId: 'courtyard',
			records: { reactor: { runs: 2 }, courtyard: { bestScore: 9600 } }
		});
		const upgraded = mergeShooterSaves(expanded, corrupt);
		expect(upgraded.selectedArenaId).toBe('courtyard');
		expect(upgraded.records.courtyard.medal).toBe('gold');
		expect(upgraded.records.reactor.runs).toBe(2);
		expect(upgraded.records.warehouse.bestWave).toBe(200);

		const local = recordShooterRun(createDefaultShooterSave(), {
			arenaId: 'warehouse',
			score: 4_500,
			wave: 4,
			wavesCleared: 3,
			kills: 26,
			critKills: 6,
			barrelKills: 4,
			shotsFired: 60,
			shotsHit: 40,
			durationMs: 42_000
		}).save;

		const cloud = recordShooterRun(createDefaultShooterSave(), {
			arenaId: 'foundry',
			score: 9_600,
			wave: 7,
			wavesCleared: 6,
			kills: 54,
			critKills: 14,
			barrelKills: 8,
			shotsFired: 120,
			shotsHit: 85,
			durationMs: 78_000
		}).save;

		const merged = mergeShooterSaves(local, cloud);
		expect(merged.records.warehouse.bestScore).toBe(4_500);
		expect(merged.records.foundry.bestScore).toBe(9_600);
		expect(merged.records.warehouse.medal).toBe('silver');
		expect(merged.records.foundry.medal).toBe('gold');

		const metrics = extractShooterMetrics(merged);
		expect(metrics).toEqual({
			bestScore: '9,600',
			stars: 5,
			unlockedLevel: 7,
			plays: 2,
			lastPlayed: null
		});
		expect(shooterSaveDescriptor.summarize(merged)).toContain('9,600');
	});

	it('constructs structured score submissions with replay digest and accuracy bounds', () => {
		const sub = createShooterScoreSubmission({
			arenaId: 'foundry',
			score: 5_200,
			wave: 5,
			wavesCleared: 4,
			kills: 30,
			critKills: 50,
			barrelKills: 8,
			shotsFired: 80,
			shotsHit: 95,
			durationMs: 55_000,
			runToken: 'tok-abc'
		});

		expect(sub.boardKey).toBe('foundry');
		expect(sub.direction).toBe('desc');
		expect(sub.runToken).toBe('tok-abc');
		expect(sub.replay).toEqual([1, 55_000, 4, 30, 30, 8, 80]);
		expect(sub.meta).toEqual({
			arenaId: 'foundry',
			wave: 5,
			wavesCleared: 4,
			kills: 30,
			critKills: 30,
			barrelKills: 8,
			durationMs: 55_000,
			accuracyPct: 100,
			medal: 'silver'
		});
	});
});
