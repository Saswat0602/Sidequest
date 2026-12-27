import { describe, expect, it } from 'vitest';
import { createShooterScoreSubmission } from '#lib/games/shooter/progression/save.js';
import { shooterServerPlugin } from '#lib/server/games/shooter-plugin.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

describe('Shooter server anti-cheat plugin', () => {
	it.each(['warehouse', 'foundry', 'reactor', 'courtyard'] as const)(
		'accepts %s runs with matching replay digests and computes min run duration',
		(arenaId) => {
			const validSub = createShooterScoreSubmission({
				arenaId,
				score: 4_200,
				wave: 4,
				wavesCleared: 3,
				kills: 28,
				critKills: 5,
				barrelKills: 3,
				shotsFired: 72,
				shotsHit: 48,
				durationMs: 42_000
			});

			const validated = shooterServerPlugin.validateScore(validSub);
			expect(validated).not.toBeNull();
			if (!validated) return;

			expect(validated.boardKey).toBe(arenaId);
			expect(
				shooterServerPlugin.validateScore({
					...validSub,
					boardKey: 'missing',
					meta: { ...validSub.meta, arenaId: 'missing' }
				})
			).toBeNull();
			expect(
				shooterServerPlugin.verifyReplay?.(
					{ ...validSub, replay: [99, 42000, 3, 28, 5, 3, 72] },
					validated
				)
			).toBe(false);
			expect(validSub.replay).toEqual([
				['warehouse', 'foundry', 'reactor', 'courtyard'].indexOf(arenaId),
				42000,
				3,
				28,
				5,
				3,
				72
			]);
			expect(validated.value).toBe(4_200);
			expect(validated.meta.medal).toBe(arenaId === 'warehouse' ? 'silver' : 'bronze');
			expect(shooterServerPlugin.verifyReplay?.(validSub, validated)).toBe(true);
			expect(shooterServerPlugin.getMinRunDurationMs?.(validated)).toBe(7_500);
		}
	);

	it('rejects fabricated scores, impossible kill counts, invalid replay tuples, and speedhacks', () => {
		const forgedScore = shooterServerPlugin.validateScore({
			boardKey: 'warehouse',
			direction: 'desc',
			value: 999_999,
			formattedValue: '999,999',
			meta: {
				arenaId: 'warehouse',
				wave: 2,
				wavesCleared: 1,
				kills: 6,
				critKills: 1,
				barrelKills: 0,
				durationMs: 12_000,
				accuracyPct: 75
			}
		});
		expect(forgedScore).toBeNull();

		const shortRun = shooterServerPlugin.validateScore({
			boardKey: 'foundry',
			direction: 'desc',
			value: 600,
			formattedValue: '600',
			meta: {
				arenaId: 'foundry',
				wave: 1,
				wavesCleared: 0,
				kills: 3,
				critKills: 0,
				barrelKills: 0,
				durationMs: 1_500,
				accuracyPct: 60
			}
		});
		expect(shortRun).toBeNull();

		const invalidCritRatio = shooterServerPlugin.validateScore({
			boardKey: 'foundry',
			direction: 'desc',
			value: 900,
			formattedValue: '900',
			meta: {
				arenaId: 'foundry',
				wave: 2,
				wavesCleared: 1,
				kills: 6,
				critKills: 10,
				barrelKills: 0,
				durationMs: 15_000,
				accuracyPct: 60
			}
		});
		expect(invalidCritRatio).toBeNull();

		const sub = createShooterScoreSubmission({
			arenaId: 'warehouse',
			score: 2_000,
			wave: 2,
			wavesCleared: 1,
			kills: 10,
			critKills: 2,
			barrelKills: 1,
			shotsFired: 30,
			shotsHit: 20,
			durationMs: 22_000
		});
		const validated = shooterServerPlugin.validateScore(sub);
		expect(validated).not.toBeNull();
		if (validated) {
			expect(
				shooterServerPlugin.verifyReplay?.(
					{ ...sub, replay: [1, 22_000, 1, 10, 2, 1, 30] },
					validated
				)
			).toBe(false);
			expect(shooterServerPlugin.verifyReplay?.({ ...sub, replay: undefined }, validated)).toBe(
				false
			);
		}
	});

	it('reconciles persisted records and ranking contributions solely from verified scores', () => {
		const tamperedIncoming = {
			schemaVersion: 1,
			selectedArenaId: 'warehouse',
			muted: true,
			records: {
				warehouse: { bestScore: 50_000, bestWave: 99, bestKills: 900, medal: 'gold', runs: 1 },
				foundry: { bestScore: 0, bestWave: 1, bestKills: 0, medal: 'none', runs: 0 }
			}
		};
		const verifiedScores: readonly GameScoreDoc[] = [
			{
				userId: 'u1',
				handle: 'ace',
				gameSlug: 'shooter',
				boardKey: 'warehouse',
				direction: 'desc',
				value: 4_100,
				sortKey: -4_100,
				formattedValue: '4,100',
				pointsEarned: 75,
				meta: { arenaId: 'warehouse', wave: 4, kills: 24, medal: 'silver' },
				updatedAt: new Date('2026-12-16T00:00:00.000Z')
			}
		];

		const reconciled = shooterServerPlugin.reconcileState?.(tamperedIncoming, null, verifiedScores);
		expect(reconciled).toBeDefined();
		const records = reconciled?.state.records as Record<
			string,
			{ bestScore: number; medal: string }
		>;
		expect(records.warehouse.bestScore).toBe(4_100);
		expect(records.warehouse.medal).toBe('silver');
		expect(shooterServerPlugin.computeRankingContribution(verifiedScores)).toEqual({
			arcadePoints: 75,
			goldMedals: 0,
			silverMedals: 1,
			bronzeMedals: 0
		});
	});
});

it('bounds boss points by the number of fifth waves reached', () => {
	const run = createShooterScoreSubmission({
		arenaId: 'reactor',
		score: 45100,
		wave: 6,
		wavesCleared: 5,
		kills: 74,
		critKills: 4,
		barrelKills: 0,
		shotsFired: 300,
		shotsHit: 160,
		durationMs: 150000
	});
	expect(shooterServerPlugin.validateScore(run)).not.toBeNull();
	// Legitimate wave 5 boss-summoned minion kills are accepted
	const withMinions = createShooterScoreSubmission({
		arenaId: 'reactor',
		score: 45100,
		wave: 6,
		wavesCleared: 5,
		kills: 76,
		critKills: 4,
		barrelKills: 0,
		shotsFired: 300,
		shotsHit: 160,
		durationMs: 150000
	});
	expect(shooterServerPlugin.validateScore(withMinions)).not.toBeNull();
	expect(
		shooterServerPlugin.validateScore({ ...run, meta: { ...run.meta, kills: 120 } })
	).toBeNull();
	expect(shooterServerPlugin.validateScore({ ...run, value: 47000 })).toBeNull();
});

it('validates canonical v2 rank grades and rejects forged rank or peakCombo claims', () => {
	const v2Run = createShooterScoreSubmission({
		arenaId: 'warehouse',
		score: 4_200,
		wave: 4,
		wavesCleared: 3,
		kills: 28,
		critKills: 5,
		barrelKills: 3,
		shotsFired: 72,
		shotsHit: 48,
		durationMs: 42_000,
		peakCombo: 8
	});
	const valid = shooterServerPlugin.validateScore(v2Run);
	expect(valid).not.toBeNull();
	expect(valid?.meta.rank).toBe('A');
	expect(valid?.meta.peakCombo).toBe(8);

	// Forged rank on low run is rejected
	const lowRun = createShooterScoreSubmission({
		arenaId: 'warehouse',
		score: 400,
		wave: 1,
		wavesCleared: 0,
		kills: 3,
		critKills: 0,
		barrelKills: 0,
		shotsFired: 20,
		shotsHit: 5,
		durationMs: 12_000,
		peakCombo: 1
	});
	expect(shooterServerPlugin.validateScore(lowRun)?.meta.rank).toBe('C');
	expect(
		shooterServerPlugin.validateScore({ ...lowRun, meta: { ...lowRun.meta, rank: 'S' } })
	).toBeNull();
	expect(
		shooterServerPlugin.validateScore({ ...lowRun, meta: { ...lowRun.meta, peakCombo: 99 } })
	).toBeNull();

	// Reconciliation ignores tampered incoming bestRank and derives strictly from verified DB scores
	const reconciled = shooterServerPlugin.reconcileState?.(
		{
			schemaVersion: 2,
			selectedArenaId: 'warehouse',
			records: {
				warehouse: { bestScore: 99999, bestWave: 50, bestKills: 999, bestRank: 'S', runs: 1 }
			}
		},
		null,
		[
			{
				userId: 'u1',
				handle: 'ace',
				gameSlug: 'shooter',
				boardKey: 'warehouse',
				direction: 'desc',
				value: 1_600,
				sortKey: -1_600,
				formattedValue: '1,600',
				pointsEarned: 40,
				meta: { arenaId: 'warehouse', wave: 2, kills: 10, medal: 'bronze', rank: 'B' },
				updatedAt: new Date('2026-12-27T00:00:00.000Z')
			}
		]
	);
	const rec = (reconciled?.state.records as Record<string, { bestRank: string }>).warehouse;
	expect(rec.bestRank).toBe('B');
});
