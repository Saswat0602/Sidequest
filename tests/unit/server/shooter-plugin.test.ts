import { describe, expect, it } from 'vitest';
import { createShooterScoreSubmission } from '#lib/games/shooter/progression/save.js';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import { clearConsumedRunsForTest, issueRunToken } from '#lib/server/games/anti-cheat.js';
import { shooterServerPlugin } from '#lib/server/games/shooter-plugin.js';
import type {
	GameScoreDoc,
	GameStateDoc,
	GlobalLeaderboardRepository,
	GlobalRankingDoc,
	RunTokenRepository,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	loadUnifiedGameState,
	submitUnifiedGameScore,
	syncUnifiedGameState
} from '#lib/server/services/game-sync-service.js';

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

	// Forged rank without peakCombo must be rejected
	const rankWithoutCombo = {
		...lowRun,
		meta: { ...lowRun.meta, rank: 'S' }
	};
	delete (rankWithoutCombo.meta as Record<string, unknown>).peakCombo;
	expect(shooterServerPlugin.validateScore(rankWithoutCombo)).toBeNull();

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

it('persists verified shooter scores, preserves bestRank across lower-score runs, and migrates v1->v2 via sync service', async () => {
	clearConsumedRunsForTest();
	const secret = 'shooter-test-session-secret-32-bytes!!';
	const user: PublicUser = {
		id: 'shooter-u1',
		handle: 'vanguard',
		authProvider: 'local',
		hasEmail: false
	};
	const states = new Map<string, GameStateDoc>();
	const scores = new Map<string, GameScoreDoc>();
	const rankings = new Map<string, GlobalRankingDoc>();
	const consumed = new Set<string>();

	const gamesRepo: UnifiedGameRepository = {
		getGameState: (uid, slug) => Promise.resolve(states.get(`${uid}:${slug}`) ?? null),
		listUserGameStates: () => Promise.resolve([]),
		saveGameState: (doc, prevRev) => {
			const k = `${doc.userId}:${doc.gameSlug}`;
			if ((states.get(k)?.revision ?? null) !== prevRev) return Promise.resolve(false);
			states.set(k, doc);
			return Promise.resolve(true);
		},
		getUserScore: (uid, slug, board) =>
			Promise.resolve(scores.get(`${uid}:${slug}:${board}`) ?? null),
		listUserGameScores: (uid, slug) =>
			Promise.resolve(
				Array.from(scores.values()).filter((s) => s.userId === uid && s.gameSlug === slug)
			),
		upsertGameScore: (doc, prevRev) => {
			const k = `${doc.userId}:${doc.gameSlug}:${doc.boardKey}`;
			if ((scores.get(k)?.revision ?? null) !== prevRev) return Promise.resolve(false);
			scores.set(k, doc);
			return Promise.resolve(true);
		},
		getLeaderboard: (_slug, board) =>
			Promise.resolve(
				Array.from(scores.values())
					.filter((s) => s.boardKey === board)
					.map((s, idx) => ({
						rank: idx + 1,
						userId: s.userId,
						handle: s.handle,
						gameSlug: s.gameSlug,
						boardKey: s.boardKey,
						direction: s.direction,
						value: s.value,
						formattedValue: s.formattedValue,
						meta: s.meta,
						updatedAt: s.updatedAt.toISOString()
					}))
			)
	};

	const globalRepo: GlobalLeaderboardRepository = {
		getUserRanking: (uid) => Promise.resolve(rankings.get(uid) ?? null),
		upsertRanking: (doc, prevRev) => {
			if ((rankings.get(doc.userId)?.revision ?? null) !== prevRev) return Promise.resolve(false);
			rankings.set(doc.userId, doc);
			return Promise.resolve(true);
		},
		getTopRankings: () => Promise.resolve([])
	};

	const runTokenRepo: RunTokenRepository = {
		consumeRunIdOnce: ({ runId }) => {
			if (consumed.has(runId)) return Promise.resolve(false);
			consumed.add(runId);
			return Promise.resolve(true);
		},
		releaseRunId: (runId) => {
			consumed.delete(runId);
			return Promise.resolve();
		}
	};

	// 1. Seed a legacy v1 save and verify migration to v2 ignores forged bestRank
	const v1Sync = await syncUnifiedGameState(
		gamesRepo,
		user,
		'shooter',
		JSON.stringify({
			schemaVersion: 1,
			selectedArenaId: 'warehouse',
			selectedWeaponId: 'smg',
			muted: false,
			records: {
				warehouse: { bestScore: 99_999, bestWave: 50, bestKills: 900, bestRank: 'S', runs: 2 }
			}
		})
	);
	expect(v1Sync.ok).toBe(true);
	if (v1Sync.ok) {
		expect(v1Sync.doc.schemaVersion).toBe(3);
		const wh = (v1Sync.doc.state.records as Record<string, { bestScore: number; bestRank: string }>)
			.warehouse;
		expect(wh.bestScore).toBe(0);
		expect(wh.bestRank).toBe('none');
	}

	// 2. Submit high-score Run 1 (9,200, Rank A, Wave 4) with signed runToken
	const t0 = 1_700_000_000_000;
	const token1 = issueRunToken(user.id, 'shooter', secret, t0, 600_000, 'warehouse');
	const run1 = {
		...createShooterScoreSubmission({
			arenaId: 'warehouse',
			score: 9_200,
			wave: 4,
			wavesCleared: 3,
			kills: 28,
			critKills: 6,
			barrelKills: 3,
			shotsFired: 80,
			shotsHit: 48,
			durationMs: 45_000,
			peakCombo: 6,
			runToken: token1
		}),
		submissionId: 'shooter-sub-0001'
	};
	const res1 = await submitUnifiedGameScore(gamesRepo, globalRepo, user, 'shooter', run1, {
		secret,
		requireRunToken: true,
		runTokenRepo,
		nowMs: t0 + 45_000
	});
	expect(res1.ok).toBe(true);
	if (res1.ok) expect(res1.isNewBest).toBe(true);

	// 3. Replaying the same runToken without submissionId dedupe is rejected
	const replayRes = await submitUnifiedGameScore(
		gamesRepo,
		globalRepo,
		user,
		'shooter',
		{ ...run1, submissionId: 'shooter-sub-0002' },
		{ secret, requireRunToken: true, runTokenRepo, nowMs: t0 + 46_000 }
	);
	expect(replayRes.ok).toBe(false);
	if (!replayRes.ok) expect(replayRes.status).toBe(409);

	// 4. Submit lower-score Run 2 (7,400) that clears Wave 5 (boss + 2 minions) with Rank S
	const token2 = issueRunToken(user.id, 'shooter', secret, t0 + 50_000, 600_000, 'warehouse');
	const run2 = {
		...createShooterScoreSubmission({
			arenaId: 'warehouse',
			score: 7_400,
			wave: 6,
			wavesCleared: 5,
			kills: 76,
			critKills: 12,
			barrelKills: 4,
			shotsFired: 200,
			shotsHit: 160,
			durationMs: 110_000,
			peakCombo: 14,
			runToken: token2
		}),
		submissionId: 'shooter-sub-0003'
	};
	const res2 = await submitUnifiedGameScore(gamesRepo, globalRepo, user, 'shooter', run2, {
		secret,
		requireRunToken: true,
		runTokenRepo,
		nowMs: t0 + 160_000
	});
	expect(res2.ok).toBe(true);
	if (res2.ok) expect(res2.isNewBest).toBe(false);

	// 5. Leaderboard keeps 9,200 AND score doc keeps bestRank 'S', bestWave 6, bestKills 76
	const storedScore = scores.get(`${user.id}:shooter:warehouse`);
	expect(storedScore?.value).toBe(9_200);
	expect(storedScore?.meta.bestRank).toBe('S');
	expect(storedScore?.meta.bestWave).toBe(6);
	expect(storedScore?.meta.bestKills).toBe(76);

	// 6. Fresh cross-device load (existing state deleted) recovers bestRank 'S' strictly from scores
	states.delete(`${user.id}:shooter`);
	const fresh = await loadUnifiedGameState(gamesRepo, user, 'shooter');
	expect(fresh.ok).toBe(true);
	if (fresh.ok) {
		const wh = (
			fresh.doc.state.records as Record<
				string,
				{ bestScore: number; bestWave: number; bestKills: number; bestRank: string; medal: string }
			>
		).warehouse;
		expect(wh.bestScore).toBe(9_200);
		expect(wh.bestWave).toBe(6);
		expect(wh.bestKills).toBe(76);
		expect(wh.bestRank).toBe('S');
		expect(wh.medal).toBe('gold');
	}
});
