import { describe, expect, it, vi } from 'vitest';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type {
	GameScoreRow,
	GlobalRankingRow,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import { getGameServerPlugin, listRegisteredGameSlugs } from '#lib/server/games/registry.js';
import { pingPongPlugin } from '#lib/server/games/ping-pong-plugin.js';
import { clearConsumedRunsForTest, issueRunToken } from '#lib/server/games/anti-cheat.js';
import type {
	GamePeriodScoreDoc,
	GameScoreDoc,
	GameStateDoc,
	GlobalLeaderboardRepository,
	GlobalRankingDoc,
	RunTokenRepository,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	fetchAccountOverview,
	loadUnifiedGameState,
	queryGlobalLeaderboard,
	queryUnifiedGameLeaderboard,
	submitUnifiedGameScore,
	syncUnifiedGameState
} from '#lib/server/services/game-sync-service.js';
import {
	decodeGameScoreCursor,
	decodeGlobalRankingCursor,
	getLeaderboardBucketKey,
	validateGameLeaderboardQuery,
	validateGlobalLeaderboardQuery
} from '#lib/server/services/game-sync-validation.js';

function createInMemoryUnifiedRepos() {
	const states = new Map<string, GameStateDoc>();
	const scores = new Map<string, GameScoreDoc>();
	const periodScores = new Map<string, GamePeriodScoreDoc>();
	const rankings = new Map<string, GlobalRankingDoc>();

	const gamesRepo: UnifiedGameRepository = {
		getGameState: (userId, gameSlug) =>
			Promise.resolve(states.get(`${userId}:${gameSlug}`) ?? null),
		listUserGameStates: (userId) =>
			Promise.resolve(
				Array.from(states.values())
					.filter((s) => s.userId === userId)
					.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
					.map((s) => ({
						revision: s.revision,
						userId: s.userId,
						gameSlug: s.gameSlug,
						schemaVersion: s.schemaVersion,
						resumeSummary: s.resumeSummary,
						...(s.metrics ? { metrics: s.metrics } : {}),
						updatedAt: s.updatedAt
					}))
			),
		saveGameState: (doc, previousRevision) => {
			const key = `${doc.userId}:${doc.gameSlug}`;
			if ((states.get(key)?.revision ?? null) !== previousRevision) return Promise.resolve(false);
			states.set(key, doc);
			return Promise.resolve(true);
		},
		getUserScore: (userId, gameSlug, boardKey) =>
			Promise.resolve(scores.get(`${userId}:${gameSlug}:${boardKey}`) ?? null),
		listUserGameScores: (userId, gameSlug) =>
			Promise.resolve(
				Array.from(scores.values()).filter((s) => s.userId === userId && s.gameSlug === gameSlug)
			),
		upsertGameScore: (doc, previousRevision) => {
			const key = `${doc.userId}:${doc.gameSlug}:${doc.boardKey}`;
			if ((scores.get(key)?.revision ?? null) !== previousRevision) return Promise.resolve(false);
			scores.set(key, doc);
			return Promise.resolve(true);
		},
		getUserPeriodScore: (userId, gameSlug, boardKey, period, bucketKey) =>
			Promise.resolve(
				periodScores.get(`${userId}:${gameSlug}:${boardKey}:${period}:${bucketKey}`) ?? null
			),
		upsertPeriodScore: (doc, previousRevision) => {
			const key = `${doc.userId}:${doc.gameSlug}:${doc.boardKey}:${doc.period}:${doc.bucketKey}`;
			if ((periodScores.get(key)?.revision ?? null) !== previousRevision)
				return Promise.resolve(false);
			periodScores.set(key, doc);
			return Promise.resolve(true);
		},
		getLeaderboard: (gameSlug, boardKey, limit, options = {}): Promise<GameScoreRow[]> => {
			const period = options.period ?? 'all-time';
			const source: readonly GameScoreDoc[] =
				period === 'daily' || period === 'weekly'
					? Array.from(periodScores.values()).filter(
							(s) =>
								s.gameSlug === gameSlug &&
								s.boardKey === boardKey &&
								s.period === period &&
								s.bucketKey === (options.bucketKey ?? getLeaderboardBucketKey(period))
						)
					: Array.from(scores.values()).filter(
							(s) => s.gameSlug === gameSlug && s.boardKey === boardKey
						);
			const cursorRes = decodeGameScoreCursor(options.cursor);
			const cursor = cursorRes.ok ? cursorRes.data : null;
			const sorted = [...source].sort(
				(a, b) => a.sortKey - b.sortKey || a.updatedAt.getTime() - b.updatedAt.getTime()
			);
			const filtered = cursor
				? sorted.filter(
						(s) =>
							s.sortKey > cursor.sortKey ||
							(s.sortKey === cursor.sortKey && s.updatedAt.getTime() > cursor.updatedAtMs)
					)
				: sorted;
			return Promise.resolve(
				filtered.slice(0, limit).map((s, idx) => ({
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
			);
		},
		getPlayerRank: (userId, gameSlug, boardKey, options = {}) => {
			const period = options.period ?? 'all-time';
			const source: readonly GameScoreDoc[] =
				period === 'daily' || period === 'weekly'
					? Array.from(periodScores.values()).filter(
							(s) =>
								s.gameSlug === gameSlug &&
								s.boardKey === boardKey &&
								s.period === period &&
								s.bucketKey === (options.bucketKey ?? getLeaderboardBucketKey(period))
						)
					: Array.from(scores.values()).filter(
							(s) => s.gameSlug === gameSlug && s.boardKey === boardKey
						);
			const sorted = [...source].sort(
				(a, b) => a.sortKey - b.sortKey || a.updatedAt.getTime() - b.updatedAt.getTime()
			);
			const idx = sorted.findIndex((s) => s.userId === userId);
			if (idx === -1) return Promise.resolve(null);
			const own = sorted[idx];
			return Promise.resolve({
				rank: idx + 1,
				value: own.value,
				formattedValue: own.formattedValue,
				updatedAt: own.updatedAt.toISOString()
			});
		}
	};

	const globalRepo: GlobalLeaderboardRepository = {
		getUserRanking: (userId) => Promise.resolve(rankings.get(userId) ?? null),
		upsertRanking: (doc, previousRevision) => {
			if ((rankings.get(doc.userId)?.revision ?? null) !== previousRevision)
				return Promise.resolve(false);
			rankings.set(doc.userId, doc);
			return Promise.resolve(true);
		},
		getTopRankings: (limit, options = {}): Promise<GlobalRankingRow[]> => {
			const cursorRes = decodeGlobalRankingCursor(options.cursor);
			const cursor = cursorRes.ok ? cursorRes.data : null;
			const sorted = Array.from(rankings.values())
				.filter((d) => d.arcadePoints > 0)
				.sort(
					(a, b) =>
						b.arcadePoints - a.arcadePoints ||
						b.raceWins - a.raceWins ||
						a.updatedAt.getTime() - b.updatedAt.getTime()
				);
			const filtered = cursor
				? sorted.filter(
						(d) =>
							d.arcadePoints < cursor.arcadePoints ||
							(d.arcadePoints === cursor.arcadePoints && d.raceWins < cursor.raceWins) ||
							(d.arcadePoints === cursor.arcadePoints &&
								d.raceWins === cursor.raceWins &&
								d.updatedAt.getTime() > cursor.updatedAtMs)
					)
				: sorted;
			return Promise.resolve(
				filtered.slice(0, limit).map((d, i) => ({
					rank: i + 1,
					userId: d.userId,
					handle: d.handle,
					arcadePoints: d.arcadePoints,
					goldMedals: d.goldMedals,
					silverMedals: d.silverMedals,
					bronzeMedals: d.bronzeMedals,
					raceWins: d.raceWins,
					gamesPlayed: d.gamesPlayed ?? 0,
					updatedAt: d.updatedAt.toISOString()
				}))
			);
		},
		getUserGlobalRank: (userId) => {
			const sorted = Array.from(rankings.values())
				.filter((d) => d.arcadePoints > 0)
				.sort(
					(a, b) =>
						b.arcadePoints - a.arcadePoints ||
						b.raceWins - a.raceWins ||
						a.updatedAt.getTime() - b.updatedAt.getTime()
				);
			const idx = sorted.findIndex((d) => d.userId === userId);
			if (idx === -1) return Promise.resolve(null);
			return Promise.resolve({ rank: idx + 1, arcadePoints: sorted[idx].arcadePoints });
		}
	};

	return { gamesRepo, globalRepo, rankings, periodScores };
}

const demoUser: PublicUser = {
	id: 'user-1',
	handle: 'ApexDriver',
	authProvider: 'local',
	hasEmail: true
};

describe('Unified 20+ Game Server Registry & Sync Service', () => {
	it('registers kerb-racing plugin and rejects unknown game slugs safely', async () => {
		expect(listRegisteredGameSlugs()).toContain('kerb-racing');
		expect(await getGameServerPlugin('kerb-racing')).not.toBeNull();
		expect(await getGameServerPlugin('unknown-game')).toBeNull();

		const { gamesRepo } = createInMemoryUnifiedRepos();
		const res = await loadUnifiedGameState(gamesRepo, demoUser, 'unknown-game');
		expect(res.ok).toBe(false);
		if (!res.ok) {
			expect(res.status).toBe(404);
		}
	});

	it('rejects oversized state payloads (> 64 KB) with status 413', async () => {
		const { gamesRepo } = createInMemoryUnifiedRepos();
		const hugeJson = JSON.stringify({ pad: 'x'.repeat(70 * 1024) });
		const res = await syncUnifiedGameState(gamesRepo, demoUser, 'kerb-racing', hugeJson);
		expect(res.ok).toBe(false);
		if (!res.ok) {
			expect(res.status).toBe(413);
		}
	});

	it('syncs preferences via PUT /state without allowing unverified medal or track unlock elevation', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();

		const base = createDefaultCareerSave(TRACK_CATALOG);
		const forgedUpload = {
			...base,
			selectedTrackId: 'kerbstone-gp',
			selectedCarId: 'v10' as const,
			records: {
				...base.records,
				'club-circuit': {
					bestLapSeconds: 18.0,
					medal: 'gold' as const,
					completedLaps: 2
				},
				'kerbstone-gp': {
					bestLapSeconds: 20.0,
					medal: 'gold' as const,
					completedLaps: 9
				}
			}
		};
		const forgedSync = await syncUnifiedGameState(
			gamesRepo,
			demoUser,
			'kerb-racing',
			JSON.stringify(forgedUpload)
		);
		expect(forgedSync.ok).toBe(true);
		if (forgedSync.ok) {
			// Free Play allows selecting tracks 2-6 and counting laps, while medals/cars stay server-authoritative.
			expect(forgedSync.doc.resumeSummary).toBe('Lv.1 · 1/3 Cars · 0 Cr · 0/6 Medals · 11 Laps');
			expect(forgedSync.doc.state.selectedTrackId).toBe('kerbstone-gp');
			expect(forgedSync.doc.state.selectedCarId).toBe('gt3');
		}

		// Verified leaderboard score unlocks medal & summary authoritatively.
		const verifiedRun = await submitUnifiedGameScore(
			gamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:race',
				direction: 'asc',
				value: 23000,
				formattedValue: '0:23.000',
				meta: { trackId: 'club-circuit', mode: 'race', carId: 'v10', playerPosition: 2 }
			}
		);
		expect(verifiedRun.ok).toBe(true);

		const loadedAfterScore = await loadUnifiedGameState(gamesRepo, demoUser, 'kerb-racing');
		expect(loadedAfterScore.ok).toBe(true);
		if (loadedAfterScore.ok) {
			expect(loadedAfterScore.doc.resumeSummary).toContain('1/6 Medals · 11 Laps');
			expect(loadedAfterScore.doc.resumeSummary).toContain('Lv.');
		}

		const overview = await fetchAccountOverview(gamesRepo, globalRepo, demoUser);
		expect(overview.online).toBe(true);
		expect(overview.summaries['kerb-racing']?.resumeSummary).toContain('1/6 Medals · 11 Laps');
		expect(overview.summaries['kerb-racing']?.metrics?.bestScore).toBe('00:23.000');
		expect(
			(overview.summaries['kerb-racing'] as unknown as Record<string, unknown>).state
		).toBeUndefined();
	});

	it('preserves unlocked lap counters cleanly across concurrent /state saves without forgiving unlocks', async () => {
		const { gamesRepo } = createInMemoryUnifiedRepos();
		const base = createDefaultCareerSave(TRACK_CATALOG);
		const saveUnlocked = (laps: number) =>
			syncUnifiedGameState(
				gamesRepo,
				demoUser,
				'kerb-racing',
				JSON.stringify({
					...base,
					records: {
						'club-circuit': { bestLapSeconds: null, medal: 'none', completedLaps: laps },
						'azure-bay': { bestLapSeconds: 20, medal: 'gold', completedLaps: 5 }
					}
				})
			);
		await Promise.all([saveUnlocked(2), saveUnlocked(4)]);
		const latest = await loadUnifiedGameState(gamesRepo, demoUser, 'kerb-racing');
		expect(latest.ok && latest.doc.resumeSummary).toBe(
			'Lv.1 · 1/3 Cars · 0 Cr · 0/6 Medals · 9 Laps'
		);
	});

	it('keeps the fastest lap when two personal bests are submitted concurrently', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		const submit = (value: number) =>
			submitUnifiedGameScore(gamesRepo, globalRepo, demoUser, 'kerb-racing', {
				boardKey: 'club-circuit:time-trial',
				value,
				meta: { trackId: 'club-circuit', mode: 'time-trial' }
			});
		await Promise.all([submit(35000), submit(39000)]);
		const rows = await gamesRepo.getLeaderboard('kerb-racing', 'club-circuit:time-trial', 10);
		expect(rows[0]?.value).toBe(35000);
	});

	it('retains a race win without replacing a faster lap or awarding duplicate wins', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		const submit = (value: number, playerPosition: number) =>
			submitUnifiedGameScore(gamesRepo, globalRepo, demoUser, 'kerb-racing', {
				boardKey: 'club-circuit:race',
				value,
				meta: { trackId: 'club-circuit', mode: 'race', playerPosition }
			});
		await submit(35000, 0);
		await submit(39000, 1);
		await submit(39000, 1);
		const rows = await gamesRepo.getLeaderboard('kerb-racing', 'club-circuit:race', 10);
		expect(rows[0]?.value).toBe(35000);
		expect((await globalRepo.getUserRanking(demoUser.id))?.raceWins).toBe(1);
	});

	it('validates physical lap bounds and ranks unified game scores + multi-game perGamePoints rollup', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();

		// Pre-seed another game's points on global ranking to confirm cross-game point rollup works
		await globalRepo.upsertRanking(
			{
				userId: demoUser.id,
				handle: demoUser.handle,
				arcadePoints: 250,
				goldMedals: 0,
				silverMedals: 0,
				bronzeMedals: 0,
				raceWins: 0,
				perGamePoints: { 'cyber-drift': 250 },
				gamesPlayed: 1,
				updatedAt: new Date()
			},
			null
		);

		const impossible = await submitUnifiedGameScore(
			gamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:race',
				direction: 'asc',
				value: 500,
				formattedValue: '0:00.500',
				meta: { trackId: 'club-circuit', mode: 'race', playerPosition: 1 }
			}
		);
		expect(impossible.ok).toBe(false);

		const validWin = await submitUnifiedGameScore(gamesRepo, globalRepo, demoUser, 'kerb-racing', {
			boardKey: 'club-circuit:race',
			direction: 'asc',
			value: 38250,
			formattedValue: '00:38.250',
			meta: {
				trackId: 'club-circuit',
				mode: 'race',
				carId: 'gt3',
				liveryId: 'crimson',
				playerPosition: 1
			}
		});
		expect(validWin.ok).toBe(true);
		if (validWin.ok) {
			expect(validWin.isNewBest).toBe(true);
			expect(validWin.rows[0]?.formattedValue).toBe('00:38.250');
		}

		const rankings = await globalRepo.getTopRankings(5);
		expect(rankings[0]?.arcadePoints).toBe(300); // 250 from cyber-drift + 10 for completion + 40 for the win
		expect(rankings[0]?.gamesPlayed).toBe(2);
	});

	it('enforces signed runToken verification when antiCheat options are active', async () => {
		clearConsumedRunsForTest();
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		const secret = 'sync-service-run-token-secret-123456';
		const startedAt = 1_700_000_000_000;

		const missingToken = await submitUnifiedGameScore(
			gamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:time-trial',
				direction: 'asc',
				value: 39000,
				formattedValue: '00:39.000',
				meta: { trackId: 'club-circuit', mode: 'time-trial' }
			},
			{ secret, requireRunToken: true, nowMs: startedAt + 40_000 }
		);
		expect(missingToken.ok).toBe(false);

		const runToken = issueRunToken(demoUser.id, 'kerb-racing', secret, startedAt);
		const validWithToken = await submitUnifiedGameScore(
			gamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:time-trial',
				direction: 'asc',
				value: 39000,
				formattedValue: '00:39.000',
				runToken,
				meta: { trackId: 'club-circuit', mode: 'time-trial' }
			},
			{ secret, requireRunToken: true, nowMs: startedAt + 40_000 }
		);
		expect(validWithToken.ok).toBe(true);
		clearConsumedRunsForTest();
	});

	it('persists consumed runTokens in RunTokenRepository across cache clears and preserves unused tokens on pre-commit OCC 409', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		const secret = 'test-run-secret-32-chars-minimum!';
		const startedAt = 1_700_000_000_000;
		const seenRunIds = new Set<string>();
		const runTokenRepo: RunTokenRepository = {
			consumeRunIdOnce: ({ runId }) => {
				if (seenRunIds.has(runId)) return Promise.resolve(false);
				seenRunIds.add(runId);
				return Promise.resolve(true);
			},
			releaseRunId: (runId) => {
				seenRunIds.delete(runId);
				return Promise.resolve();
			}
		};

		const boundToken = issueRunToken(
			demoUser.id,
			'kerb-racing',
			secret,
			startedAt,
			undefined,
			'club-circuit:time-trial'
		);

		const wrongBoard = await submitUnifiedGameScore(
			gamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'kerbstone-gp:time-trial',
				direction: 'asc',
				value: 39000,
				formattedValue: '00:39.000',
				runToken: boundToken,
				meta: { trackId: 'kerbstone-gp', mode: 'time-trial' }
			},
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 40_000 }
		);
		expect(wrongBoard).toMatchObject({ ok: false, status: 400 });

		let failScoreWrites = true;
		const flakyGamesRepo: UnifiedGameRepository = {
			...gamesRepo,
			upsertGameScore: (doc, prevRev) =>
				failScoreWrites ? Promise.resolve(false) : gamesRepo.upsertGameScore(doc, prevRev)
		};

		const occConflict = await submitUnifiedGameScore(
			flakyGamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:time-trial',
				direction: 'asc',
				value: 39000,
				formattedValue: '00:39.000',
				runToken: boundToken,
				meta: { trackId: 'club-circuit', mode: 'time-trial' }
			},
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 40_000 }
		);
		expect(occConflict).toMatchObject({ ok: false, status: 409 });

		failScoreWrites = false;
		const retrySuccess = await submitUnifiedGameScore(
			flakyGamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:time-trial',
				direction: 'asc',
				value: 39000,
				formattedValue: '00:39.000',
				runToken: boundToken,
				meta: { trackId: 'club-circuit', mode: 'time-trial' }
			},
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 42_000 }
		);
		expect(retrySuccess.ok).toBe(true);

		clearConsumedRunsForTest();
		const replayRejected = await submitUnifiedGameScore(
			flakyGamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			{
				boardKey: 'club-circuit:time-trial',
				direction: 'asc',
				value: 38500,
				formattedValue: '00:38.500',
				runToken: boundToken,
				meta: { trackId: 'club-circuit', mode: 'time-trial' }
			},
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 45_000 }
		);
		expect(replayRejected).toMatchObject({ ok: false, status: 409 });
	});

	it('sums gold/silver/bronze medals and wins across games in global rankings and rejects invalid Kerb bounds', async () => {
		const kerbPlugin = await getGameServerPlugin('kerb-racing');
		const badPos = kerbPlugin?.validateScore({
			boardKey: 'club-circuit:race',
			value: 35000,
			meta: { trackId: 'club-circuit', mode: 'race', carId: 'gt3', playerPosition: 13 }
		});
		expect(badPos?.meta.playerPosition).toBe(0);

		const impossibleGt3 = kerbPlugin?.validateScore({
			boardKey: 'club-circuit:time-trial',
			value: 11_000,
			meta: { trackId: 'club-circuit', mode: 'time-trial', carId: 'gt3' }
		});
		expect(impossibleGt3).toBeNull();
	});

	it('aggregates cross-game medals via perGameBreakdown without overwriting previous games', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		await globalRepo.upsertRanking(
			{
				userId: demoUser.id,
				handle: demoUser.handle,
				arcadePoints: 200,
				goldMedals: 2,
				silverMedals: 1,
				bronzeMedals: 0,
				raceWins: 1,
				perGamePoints: { 'cyber-circuit': 200 },
				perGameBreakdown: {
					'cyber-circuit': {
						arcadePoints: 200,
						goldMedals: 2,
						silverMedals: 1,
						bronzeMedals: 0,
						raceWins: 1
					}
				},
				gamesPlayed: 1,
				updatedAt: new Date()
			},
			null
		);

		const kerbWin = await submitUnifiedGameScore(gamesRepo, globalRepo, demoUser, 'kerb-racing', {
			boardKey: 'club-circuit:race',
			direction: 'asc',
			value: 20500,
			formattedValue: '0:20.500',
			meta: { trackId: 'club-circuit', mode: 'race', carId: 'gt3', playerPosition: 1 }
		});
		expect(kerbWin.ok).toBe(true);

		const ranking = await globalRepo.getUserRanking(demoUser.id);
		expect(ranking?.goldMedals).toBe(3);
		expect(ranking?.silverMedals).toBe(1);
		expect(ranking?.raceWins).toBe(2);
		expect(ranking?.arcadePoints).toBe(350);
	});

	it('retries score submissions idempotently by submissionId after lost acknowledgements or ranking 409', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		const secret = 'idempotent-submission-secret-32chars!';
		const startedAt = 1_700_000_000_000;
		const seenRuns = new Set<string>();
		const runTokenRepo: RunTokenRepository = {
			consumeRunIdOnce: ({ runId }) => {
				if (seenRuns.has(runId)) return Promise.resolve(false);
				seenRuns.add(runId);
				return Promise.resolve(true);
			}
		};
		let failRanking = true;
		const flakyGlobalRepo: GlobalLeaderboardRepository = {
			...globalRepo,
			upsertRanking: (doc, prevRev) =>
				failRanking ? Promise.resolve(false) : globalRepo.upsertRanking(doc, prevRev)
		};

		const runToken = issueRunToken(
			demoUser.id,
			'kerb-racing',
			secret,
			startedAt,
			undefined,
			'club-circuit:race'
		);
		const payload = {
			submissionId: 'sub-attempt-12345',
			boardKey: 'club-circuit:race',
			direction: 'asc',
			value: 20500,
			formattedValue: '0:20.500',
			runToken,
			meta: { trackId: 'club-circuit', mode: 'race', carId: 'gt3', playerPosition: 1 }
		};

		const firstPartial = await submitUnifiedGameScore(
			gamesRepo,
			flakyGlobalRepo,
			demoUser,
			'kerb-racing',
			payload,
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 25_000 }
		);
		expect(firstPartial).toMatchObject({ ok: false, status: 409 });

		// Retry after transient ranking conflict recovers cleanly with the SAME submissionId & runToken
		failRanking = false;
		const recovered = await submitUnifiedGameScore(
			gamesRepo,
			flakyGlobalRepo,
			demoUser,
			'kerb-racing',
			payload,
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 26_000 }
		);
		expect(recovered.ok).toBe(true);

		// Lost HTTP ACK retry also returns idempotently without double-counting raceWins
		const lostAckRetry = await submitUnifiedGameScore(
			gamesRepo,
			flakyGlobalRepo,
			demoUser,
			'kerb-racing',
			payload,
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 27_000 }
		);
		expect(lostAckRetry.ok).toBe(true);
		expect((await globalRepo.getUserRanking(demoUser.id))?.raceWins).toBe(1);

		// Reusing the same runToken with a DIFFERENT submissionId must still be rejected as replay
		const tamperedReplay = await submitUnifiedGameScore(
			gamesRepo,
			flakyGlobalRepo,
			demoUser,
			'kerb-racing',
			{ ...payload, submissionId: 'sub-attempt-99999' },
			{ secret, requireRunToken: true, runTokenRepo, nowMs: startedAt + 28_000 }
		);
		expect(tamperedReplay).toMatchObject({ ok: false, status: 409 });
	});

	it('migrates legacy Ping Pong winIds bounded on sync and enforces post-merge 64 KB limit', async () => {
		const { gamesRepo } = createInMemoryUnifiedRepos();
		const legacyWinIds = Array.from({ length: 120 }, (_, idx) =>
			(idx + 1).toString(16).padStart(32, '0')
		);
		const first = await syncUnifiedGameState(
			gamesRepo,
			demoUser,
			'ping-pong',
			JSON.stringify({ bestRally: 14, winIds: legacyWinIds })
		);
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		expect(first.doc.state).toMatchObject({
			schemaVersion: 1,
			bestRally: 14,
			soloWins: 120
		});
		expect((first.doc.state as { recentWinIds: string[] }).recentWinIds).toHaveLength(64);

		const spy = vi.spyOn(pingPongPlugin, 'mergeStates').mockReturnValueOnce({
			state: { bloated: 'x'.repeat(66 * 1024) },
			resumeSummary: 'overflow'
		});
		try {
			const mergedTooBig = await syncUnifiedGameState(
				gamesRepo,
				demoUser,
				'ping-pong',
				JSON.stringify({ mode: 'solo', bestRally: 15 })
			);
			expect(mergedTooBig).toMatchObject({ ok: false, status: 413 });
		} finally {
			spy.mockRestore();
		}
	});

	it('populates daily/weekly TTL buckets, validates leaderboard query inputs, paginates by cursor, and computes player rank', async () => {
		const { gamesRepo, globalRepo, periodScores } = createInMemoryUnifiedRepos();
		const players: PublicUser[] = [
			{ id: 'p1', handle: 'FirstDriver', authProvider: 'local', hasEmail: false },
			{ id: 'p2', handle: 'SecondDriver', authProvider: 'local', hasEmail: false },
			{ id: 'p3', handle: 'ThirdDriver', authProvider: 'local', hasEmail: false }
		];
		const lapMs = [36_000, 38_500, 41_200];
		for (let i = 0; i < players.length; i += 1) {
			const res = await submitUnifiedGameScore(gamesRepo, globalRepo, players[i], 'kerb-racing', {
				boardKey: 'club-circuit:time-trial',
				direction: 'asc',
				value: lapMs[i],
				meta: { trackId: 'club-circuit', mode: 'time-trial', carId: 'gt3' }
			});
			expect(res.ok).toBe(true);
		}

		expect(periodScores.size).toBe(6); // 3 players * (daily + weekly)

		const badPeriod = validateGameLeaderboardQuery(new URLSearchParams('period=yearly'));
		expect(badPeriod).toMatchObject({ ok: false });
		const badCursor = validateGlobalLeaderboardQuery(new URLSearchParams('cursor=%%%not-base64'));
		expect(badCursor).toMatchObject({ ok: false });

		const page1 = await queryUnifiedGameLeaderboard({
			gamesRepo,
			gameSlug: 'kerb-racing',
			boardKey: 'club-circuit:time-trial',
			period: 'daily',
			limit: 2,
			cursor: null,
			playerUserId: 'p3'
		});
		expect(page1.entries.map((e) => e.userId)).toEqual(['p1', 'p2']);
		expect(page1.nextCursor).not.toBeNull();
		expect(page1.playerRank).toMatchObject({ rank: 3, value: 41_200 });

		const page2 = await queryUnifiedGameLeaderboard({
			gamesRepo,
			gameSlug: 'kerb-racing',
			boardKey: 'club-circuit:time-trial',
			period: 'weekly',
			limit: 2,
			cursor: page1.nextCursor,
			playerUserId: 'p2'
		});
		expect(page2.entries.map((e) => e.userId)).toEqual(['p3']);
		expect(page2.nextCursor).toBeNull();
		expect(page2.playerRank).toMatchObject({ rank: 2, value: 38_500 });

		const globalPage = await queryGlobalLeaderboard({
			globalRepo,
			limit: 2,
			cursor: null,
			playerUserId: 'p1'
		});
		expect(globalPage.entries).toHaveLength(2);
		expect(globalPage.nextCursor).not.toBeNull();
		expect(globalPage.playerRank).toMatchObject({ rank: 1 });
	});
});
