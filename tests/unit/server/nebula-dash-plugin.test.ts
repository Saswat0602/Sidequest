import { describe, expect, it } from 'vitest';
import { createNebulaScoreSubmission } from '#lib/games/nebula-dash/progression/save.js';
import { nebulaDashServerPlugin } from '#lib/server/games/nebula-dash-plugin.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

describe('nebulaDashServerPlugin anti-cheat validation & reconciliation', () => {
	it('accepts valid submissions with matching 7-int replay digests', () => {
		const sub = createNebulaScoreSubmission({
			difficulty: 'ace',
			startShip: 'valkyrie',
			score: 45_000,
			sectorReached: 4,
			kills: 90,
			elitesDestroyed: 10,
			bossesDefeated: 1,
			maxCombo: 4.5,
			durationMs: 120_000,
			victory: false
		});

		const validated = nebulaDashServerPlugin.validateScore(sub);
		expect(validated).not.toBeNull();
		if (!validated) return;
		expect(validated.boardKey).toBe('ace');
		expect(validated.pointsEarned).toBe(75);
		expect(nebulaDashServerPlugin.verifyReplay?.(sub, validated)).toBe(true);
		expect(nebulaDashServerPlugin.getMinRunDurationMs?.(validated)).toBe(52_000);
	});

	it('rejects inflated scores, short durations, impossible victories, and forged replays', () => {
		const base = createNebulaScoreSubmission({
			difficulty: 'veteran',
			startShip: 'titan',
			score: 26_000,
			sectorReached: 2,
			kills: 30,
			elitesDestroyed: 4,
			bossesDefeated: 1,
			maxCombo: 2.4,
			durationMs: 45_000,
			victory: false
		});

		expect(nebulaDashServerPlugin.validateScore({ ...base, value: 4_999_999 })).toBeNull();
		expect(
			nebulaDashServerPlugin.validateScore({
				...base,
				meta: { ...base.meta, durationMs: 5_000 }
			})
		).toBeNull();
		expect(
			nebulaDashServerPlugin.validateScore({
				...base,
				meta: { ...base.meta, victory: true, sectorReached: 4, bossesDefeated: 1 }
			})
		).toBeNull();
		expect(
			nebulaDashServerPlugin.validateScore({
				...base,
				meta: { ...base.meta, elitesDestroyed: 99 }
			})
		).toBeNull();

		const validated = nebulaDashServerPlugin.validateScore(base);
		expect(validated).not.toBeNull();
		if (validated) {
			expect(nebulaDashServerPlugin.verifyReplay?.({ ...base, replay: undefined }, validated)).toBe(
				false
			);
			expect(
				nebulaDashServerPlugin.verifyReplay?.(
					{ ...base, replay: [0, 0, 45_000, 2, 30, 1, 24] },
					validated
				)
			).toBe(false);
		}
	});

	it('reconciles authoritative state and ranking contribution from verified scores', () => {
		const tamperedIncoming = {
			schemaVersion: 1,
			selectedShipId: 'spectre',
			selectedDifficulty: 'nightmare',
			autoFire: true,
			muted: false,
			records: {
				veteran: {
					bestScore: 999_999,
					bestSector: 20,
					bestKills: 9999,
					victories: 5,
					medal: 'gold',
					runs: 2
				},
				ace: { bestScore: 0, bestSector: 1, bestKills: 0, victories: 0, medal: 'none', runs: 0 },
				nightmare: {
					bestScore: 0,
					bestSector: 1,
					bestKills: 0,
					victories: 0,
					medal: 'none',
					runs: 0
				}
			}
		};
		const verifiedScores: readonly GameScoreDoc[] = [
			{
				userId: 'u1',
				handle: 'ace',
				gameSlug: 'nebula-dash',
				boardKey: 'veteran',
				direction: 'desc',
				value: 25_000,
				sortKey: -25_000,
				formattedValue: '25,000',
				pointsEarned: 75,
				meta: { sectorReached: 3, kills: 60, victory: false },
				updatedAt: new Date('2026-12-20T00:00:00.000Z')
			}
		];

		const reconciled = nebulaDashServerPlugin.reconcileState?.(
			tamperedIncoming,
			null,
			verifiedScores
		);
		expect(reconciled).toBeDefined();
		const records = reconciled?.state.records as Record<
			string,
			{ bestScore: number; medal: string }
		>;
		expect(records.veteran.bestScore).toBe(25_000);
		expect(records.veteran.medal).toBe('silver');
		expect(nebulaDashServerPlugin.computeRankingContribution(verifiedScores)).toEqual({
			arcadePoints: 75,
			goldMedals: 0,
			silverMedals: 1,
			bronzeMedals: 0
		});
	});

	it('validates isolated boss-rush runs and rejects mismatched board/mode pairs', () => {
		const validBossRush = createNebulaScoreSubmission({
			difficulty: 'ace',
			startShip: 'valkyrie',
			score: 28_000,
			sectorReached: 3,
			kills: 3,
			elitesDestroyed: 0,
			bossesDefeated: 3,
			maxCombo: 2.4,
			durationMs: 45_000,
			victory: true,
			bossRush: true
		});
		const validated = nebulaDashServerPlugin.validateScore(validBossRush);
		expect(validated).not.toBeNull();
		if (validated) {
			expect(validated.boardKey).toBe('boss-rush');
			expect(nebulaDashServerPlugin.verifyReplay?.(validBossRush, validated)).toBe(true);
			expect(
				nebulaDashServerPlugin.verifyReplay?.(
					{ ...validBossRush, replay: (validBossRush.replay as number[]).slice(0, 7) },
					validated
				)
			).toBe(false);
		}

		// Reject mismatched boardKey vs mode
		expect(
			nebulaDashServerPlugin.validateScore({
				...validBossRush,
				boardKey: 'ace'
			})
		).toBeNull();
		expect(
			nebulaDashServerPlugin.validateScore({
				...validBossRush,
				meta: { ...validBossRush.meta, mode: 'campaign', bossRush: false }
			})
		).toBeNull();
		// Reject Boss Rush victory without all 3 bosses
		expect(
			nebulaDashServerPlugin.validateScore({
				...validBossRush,
				meta: { ...validBossRush.meta, bossesDefeated: 2 }
			})
		).toBeNull();
		// Reject campaign board tagged boss-rush
		expect(
			nebulaDashServerPlugin.validateScore({
				...validBossRush,
				boardKey: 'veteran',
				meta: { ...validBossRush.meta, difficulty: 'veteran', mode: 'boss-rush', bossRush: true }
			})
		).toBeNull();
	});
});
