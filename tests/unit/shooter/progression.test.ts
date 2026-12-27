import { describe, expect, it } from 'vitest';
import { computeShooterRank } from '#lib/games/shooter/game/rules.js';
import {
	createDefaultShooterSave,
	createShooterScoreSubmission,
	extractShooterMetrics,
	mergeShooterSaves,
	parseShooterSave,
	recordShooterRun,
	SHOOTER_SAVE_SCHEMA_VERSION,
	shooterSaveDescriptor
} from '#lib/games/shooter/progression/save.js';

describe('Shooter progression save & score builder', () => {
	it('sanitizes invalid payloads and merges arena records monotonically', () => {
		const corrupt = parseShooterSave({
			selectedArenaId: 'unknown',
			selectedWeaponId: 'bazooka',
			fireMode: 'burst',
			muted: 'yes',
			records: { warehouse: { bestScore: -999, bestWave: 999, runs: 'bad' } }
		});
		expect(corrupt.selectedArenaId).toBe('warehouse');
		expect(corrupt.selectedWeaponId).toBe('pistol');
		expect(corrupt.fireMode).toBe('auto');
		expect(corrupt.muted).toBe(false);
		expect(corrupt.records.warehouse.bestScore).toBe(0);
		expect(corrupt.records.warehouse.bestWave).toBe(200);
		expect(corrupt.records.reactor.runs).toBe(0);
		const manual = parseShooterSave({ fireMode: 'manual' });
		expect(manual.fireMode).toBe('manual');
		expect(mergeShooterSaves(manual, corrupt).fireMode).toBe('manual');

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

	it('migrates v1 saves safely to v2 and computes deterministic S/A/B/C rank grades', () => {
		const v1Legacy = {
			schemaVersion: 1,
			selectedArenaId: 'reactor',
			selectedWeaponId: 'smg',
			muted: false,
			records: {
				reactor: { bestScore: 4_500, bestWave: 4, bestKills: 29, medal: 'silver', runs: 3 }
			}
		};
		const migrated = parseShooterSave(v1Legacy);
		expect(migrated.schemaVersion).toBe(SHOOTER_SAVE_SCHEMA_VERSION);
		expect(migrated.fireMode).toBe('auto');
		expect(migrated.records.reactor).toEqual({
			bestScore: 4_500,
			bestWave: 4,
			bestKills: 29,
			medal: 'silver',
			bestRank: 'none',
			runs: 3
		});

		expect(
			computeShooterRank({ wave: 6, wavesCleared: 5, accuracyPct: 80, peakCombo: 14, kills: 60 })
		).toBe('S');
		expect(
			computeShooterRank({ wave: 4, wavesCleared: 3, accuracyPct: 60, peakCombo: 5, kills: 30 })
		).toBe('A');
		expect(
			computeShooterRank({ wave: 2, wavesCleared: 1, accuracyPct: 45, peakCombo: 3, kills: 10 })
		).toBe('B');
		expect(
			computeShooterRank({ wave: 1, wavesCleared: 0, accuracyPct: 20, peakCombo: 1, kills: 2 })
		).toBe('C');
		expect(
			computeShooterRank({ wave: 1, wavesCleared: 0, accuracyPct: 0, peakCombo: 0, kills: 0 })
		).toBe('none');

		const outcome = recordShooterRun(migrated, {
			arenaId: 'reactor',
			score: 9_000,
			wave: 6,
			wavesCleared: 5,
			kills: 60,
			critKills: 12,
			barrelKills: 5,
			shotsFired: 100,
			shotsHit: 80,
			durationMs: 90_000,
			peakCombo: 14
		});
		expect(outcome.rank).toBe('S');
		expect(outcome.save.records.reactor.bestRank).toBe('S');
		expect(outcome.save.schemaVersion).toBe(3);

		const v2Sub = createShooterScoreSubmission({
			arenaId: 'reactor',
			score: 9_000,
			wave: 6,
			wavesCleared: 5,
			kills: 60,
			critKills: 12,
			barrelKills: 5,
			shotsFired: 100,
			shotsHit: 80,
			durationMs: 90_000,
			peakCombo: 14
		});
		expect(v2Sub.meta?.rank).toBe('S');
		expect(v2Sub.meta?.peakCombo).toBe(14);

		// wavesCleared must clamp to safeWave so payload cannot fail server validation
		const clampedSub = createShooterScoreSubmission({
			arenaId: 'reactor',
			score: 900,
			wave: 2,
			wavesCleared: 99,
			kills: 10,
			critKills: 1,
			barrelKills: 0,
			shotsFired: 20,
			shotsHit: 10,
			durationMs: 12_000,
			peakCombo: 2
		});
		expect(clampedSub.meta?.wavesCleared).toBe(2);
	});
});
