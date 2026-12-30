import { describe, expect, it } from 'vitest';
import {
	createDefaultNebulaSave,
	createNebulaScoreSubmission
} from '#lib/games/nebula-dash/progression/save.js';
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

	it('protects wallet/unlocks in reconcileState, grandfathers legacy accounts, and validates purchases', () => {
		const tamperedIncoming = {
			schemaVersion: 2,
			selectedShipId: 'valkyrie',
			selectedFleetShip: 'mk8_valkyrie',
			unlockedShips: ['mk1_viper', 'mk8_valkyrie'],
			wallet: { xp: 999_999, level: 30, coins: 999_999, lifetimeCoins: 999_999 },
			permUpgrades: { cannons: 5 },
			records: {
				veteran: {
					bestScore: 0,
					bestSector: 1,
					bestKills: 0,
					victories: 0,
					medal: 'none',
					runs: 0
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
		const fresh = nebulaDashServerPlugin.reconcileState?.(tamperedIncoming, null, []);
		expect((fresh?.state.wallet as { coins: number }).coins).toBe(0);
		expect(fresh?.state.unlockedShips).toEqual(['mk1_viper']);
		expect(fresh?.state.selectedFleetShip).toBe('mk1_viper');

		// Legacy verified account receives one-time grandfather grant
		const legacyScore: GameScoreDoc = {
			userId: 'u-legacy',
			handle: 'vet',
			gameSlug: 'nebula-dash',
			boardKey: 'ace',
			direction: 'desc',
			value: 15_000,
			sortKey: -15_000,
			formattedValue: '15,000',
			pointsEarned: 40,
			meta: { sectorReached: 3, kills: 40, victory: false },
			updatedAt: new Date()
		};
		const grandfathered = nebulaDashServerPlugin.reconcileState?.(tamperedIncoming, null, [
			legacyScore
		]);
		expect((grandfathered?.state.wallet as { coins: number }).coins).toBe(450);
		expect((grandfathered?.state.unlockedShips as string[]).includes('mk4_phantom')).toBe(true);
		expect((grandfathered?.state.unlockedShips as string[]).includes('mk5_aegis')).toBe(true);

		// Reward crediting + idempotent purchase (420 SHD for MK-II Twin Falcon)
		const validated = nebulaDashServerPlugin.validateScore(
			createNebulaScoreSubmission({
				difficulty: 'ace',
				startShip: 'valkyrie',
				fleetShip: 'mk1_viper',
				score: 36_000,
				sectorReached: 3,
				kills: 80,
				elitesDestroyed: 6,
				bossesDefeated: 1,
				maxCombo: 4.5,
				durationMs: 180_000,
				victory: false,
				starCrystalsCollected: 20,
				bankedCrystals: 16,
				unbankedCrystals: 4
			})
		);
		expect(validated).not.toBeNull();
		if (!validated || !fresh) return;
		const rewarded1 = nebulaDashServerPlugin.computeAndApplyRunReward?.(
			validated,
			fresh.state,
			new Date()
		);
		expect(rewarded1).toBeTruthy();
		if (!rewarded1) return;
		expect(rewarded1.summary.wallet.coins).toBe(369);
		const rewarded = nebulaDashServerPlugin.computeAndApplyRunReward?.(
			validated,
			rewarded1.state,
			new Date()
		);
		expect(rewarded).toBeTruthy();
		if (!rewarded) return;
		expect(rewarded.summary.wallet.coins).toBe(738);
		const buy = nebulaDashServerPlugin.validatePurchase?.(
			rewarded.state,
			{ purchaseId: 'buy_mk2_001', kind: 'ship', itemId: 'mk2_falcon' },
			new Date()
		);
		expect(buy?.ok).toBe(true);
		if (!buy || !buy.ok) return;
		expect((buy.state.unlockedShips as string[]).includes('mk2_falcon')).toBe(true);
		const dup = nebulaDashServerPlugin.validatePurchase?.(
			buy.state,
			{ purchaseId: 'buy_mk2_001', kind: 'ship', itemId: 'mk2_falcon' },
			new Date()
		);
		expect(dup?.ok && dup.duplicate).toBe(true);

		// Endless-mode crystal clamping invariant (> 60 total stays consistent)
		const endlessSub = createNebulaScoreSubmission({
			difficulty: 'ace',
			startShip: 'valkyrie',
			fleetShip: 'mk1_viper',
			score: 95_000,
			sectorReached: 8,
			kills: 240,
			elitesDestroyed: 20,
			bossesDefeated: 3,
			maxCombo: 5.8,
			durationMs: 420_000,
			victory: false,
			starCrystalsCollected: 72,
			bankedCrystals: 55,
			unbankedCrystals: 17
		});
		expect(endlessSub.meta?.maxComboX10).toBe(50);
		expect(endlessSub.meta?.starCrystalsCollected).toBe(60);
		expect(
			(endlessSub.meta?.bankedCrystals as number) + (endlessSub.meta?.unbankedCrystals as number)
		).toBe(60);
		expect(nebulaDashServerPlugin.validateScore(endlessSub)).not.toBeNull();
	});

	it('enforces normalized stock ship on Daily Op submissions while awarding Pilot XP and Credits', () => {
		const validDaily = createNebulaScoreSubmission({
			difficulty: 'ace',
			startShip: 'valkyrie',
			fleetShip: 'mk1_viper',
			score: 18_500,
			sectorReached: 3,
			kills: 48,
			elitesDestroyed: 4,
			bossesDefeated: 1,
			maxCombo: 2.8,
			durationMs: 65_000,
			victory: false,
			dailyMode: true,
			starCrystalsCollected: 2
		});

		const validated = nebulaDashServerPlugin.validateScore(validDaily);
		expect(validated).not.toBeNull();
		if (!validated) return;
		expect(validated.meta.dailyMode).toBe(true);
		expect(validated.meta.startShip).toBe('valkyrie');
		expect(validated.meta.fleetShip).toBe('mk1_viper');
		expect(nebulaDashServerPlugin.verifyReplay?.(validDaily, validated)).toBe(true);

		const baselineState = nebulaDashServerPlugin.reconcileState?.({}, null, []);
		expect(baselineState).toBeDefined();
		if (!baselineState) return;
		const rewarded = nebulaDashServerPlugin.computeAndApplyRunReward?.(
			validated,
			baselineState.state,
			new Date()
		);
		expect(rewarded).toBeDefined();
		expect(rewarded?.summary.xpEarned).toBeGreaterThan(0);
		expect(rewarded?.summary.coinsEarned).toBeGreaterThan(0);
		expect(rewarded?.summary.wallet.xp).toBeGreaterThan(0);
		expect(rewarded?.summary.wallet.coins).toBeGreaterThan(0);

		// Legacy Daily Op submission without fleetShip remains valid for stock valkyrie
		const legacyDailyMeta = { ...validDaily.meta };
		delete (legacyDailyMeta as Record<string, unknown>).fleetShip;
		expect(
			nebulaDashServerPlugin.validateScore({ ...validDaily, meta: legacyDailyMeta })
		).not.toBeNull();

		// Reject tampered Daily Op with non-stock startShip, non-stock fleetShip, or Boss Rush board
		expect(
			nebulaDashServerPlugin.validateScore({
				...validDaily,
				meta: { ...validDaily.meta, startShip: 'titan' }
			})
		).toBeNull();
		expect(
			nebulaDashServerPlugin.validateScore({
				...validDaily,
				meta: { ...validDaily.meta, fleetShip: 'mk8_valkyrie' }
			})
		).toBeNull();
		const bossRushDaily = createNebulaScoreSubmission({
			difficulty: 'ace',
			startShip: 'valkyrie',
			fleetShip: 'mk1_viper',
			score: 20_000,
			sectorReached: 3,
			kills: 3,
			elitesDestroyed: 0,
			bossesDefeated: 3,
			maxCombo: 2.0,
			durationMs: 45_000,
			victory: true,
			bossRush: true,
			dailyMode: true
		});
		expect(nebulaDashServerPlugin.validateScore(bossRushDaily)).toBeNull();
	});

	it('preserves mouseFollow, selectedOrdnance, and bestRank during reconcileState', () => {
		const base = createDefaultNebulaSave();
		const incoming = {
			...base,
			mouseFollow: true,
			selectedOrdnance: 'cryo' as const,
			records: {
				...base.records,
				ace: { ...base.records.ace, bestRank: 'S' as const }
			}
		};
		const reconciled = nebulaDashServerPlugin.reconcileState!(
			incoming,
			base as unknown as Record<string, unknown>,
			[]
		);
		expect(reconciled.state.mouseFollow).toBe(true);
		expect(reconciled.state.selectedOrdnance).toBe('cryo');
		const recs = reconciled.state.records as Record<string, { bestRank?: string }>;
		expect(recs.ace.bestRank).toBe('S');
	});
});
