import { describe, expect, it } from 'vitest';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type {
	GameScoreRow,
	GlobalRankingRow,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import { getGameServerPlugin, listRegisteredGameSlugs } from '#lib/server/games/registry.js';
import { clearConsumedRunsForTest, issueRunToken } from '#lib/server/games/anti-cheat.js';
import type {
	GameScoreDoc,
	GameStateDoc,
	GlobalLeaderboardRepository,
	GlobalRankingDoc,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	fetchAccountOverview,
	loadUnifiedGameState,
	submitUnifiedGameScore,
	syncUnifiedGameState
} from '#lib/server/services/game-sync-service.js';

function createInMemoryUnifiedRepos() {
	const states = new Map<string, GameStateDoc>();
	const scores = new Map<string, GameScoreDoc>();
	const rankings = new Map<string, GlobalRankingDoc>();

	const gamesRepo: UnifiedGameRepository = {
		getGameState: (userId, gameSlug) =>
			Promise.resolve(states.get(`${userId}:${gameSlug}`) ?? null),
		listUserGameStates: (userId) =>
			Promise.resolve(
				Array.from(states.values())
					.filter((s) => s.userId === userId)
					.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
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
		getLeaderboard: (gameSlug, boardKey, limit): Promise<GameScoreRow[]> =>
			Promise.resolve(
				Array.from(scores.values())
					.filter((s) => s.gameSlug === gameSlug && s.boardKey === boardKey)
					.sort((a, b) => a.sortKey - b.sortKey)
					.slice(0, limit)
					.map((s, idx) => ({
						rank: idx + 1,
						userId: s.userId,
						handle: s.handle,
						gameSlug: s.gameSlug,
						boardKey: s.boardKey,
						direction: s.direction,
						value: s.value,
						formattedValue: s.formattedValue,
						pointsEarned: s.pointsEarned,
						meta: s.meta,
						updatedAt: s.updatedAt.toISOString()
					}))
			)
	};

	const globalRepo: GlobalLeaderboardRepository = {
		getUserRanking: (userId) => Promise.resolve(rankings.get(userId) ?? null),
		upsertRanking: (doc, previousRevision) => {
			if ((rankings.get(doc.userId)?.revision ?? null) !== previousRevision)
				return Promise.resolve(false);
			rankings.set(doc.userId, doc);
			return Promise.resolve(true);
		},
		getTopRankings: (limit): Promise<GlobalRankingRow[]> =>
			Promise.resolve(
				Array.from(rankings.values())
					.sort((a, b) => b.arcadePoints - a.arcadePoints)
					.slice(0, limit)
					.map((d, i) => ({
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
			)
	};

	return { gamesRepo, globalRepo, rankings };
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
		expect(getGameServerPlugin('kerb-racing')).not.toBeNull();
		expect(getGameServerPlugin('unknown-game')).toBeNull();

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

	it('merges incoming state with cloud state, computes resumeSummary without awarding public points for imported progress', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();

		const base = createDefaultCareerSave(TRACK_CATALOG);
		const initial = {
			...base,
			records: {
				...base.records,
				'club-circuit': {
					bestLapSeconds: 42.5,
					medal: 'silver' as const,
					completedLaps: 2
				}
			}
		};
		const firstSync = await syncUnifiedGameState(
			gamesRepo,
			demoUser,
			'kerb-racing',
			JSON.stringify(initial)
		);
		expect(firstSync.ok).toBe(true);

		const slowerLocal = {
			...base,
			records: {
				...base.records,
				'club-circuit': {
					bestLapSeconds: 49.0,
					medal: 'bronze' as const,
					completedLaps: 5
				}
			}
		};
		const mergedSync = await syncUnifiedGameState(
			gamesRepo,
			demoUser,
			'kerb-racing',
			JSON.stringify(slowerLocal)
		);
		expect(mergedSync.ok).toBe(true);
		if (mergedSync.ok) {
			expect(mergedSync.doc.resumeSummary).toBe('1/4 Medals · 5 Laps');
		}

		const overview = await fetchAccountOverview(gamesRepo, globalRepo, demoUser);
		expect(overview.online).toBe(true);
		expect(overview.globalPoints).toBe(0);
		expect(overview.summaries['kerb-racing']?.resumeSummary).toBe('1/4 Medals · 5 Laps');
	});

	it('preserves progress from concurrent saves on different tracks', async () => {
		const { gamesRepo } = createInMemoryUnifiedRepos();
		const base = createDefaultCareerSave(TRACK_CATALOG);
		const [first, second] = TRACK_CATALOG;
		const saveTrack = (trackId: string) =>
			syncUnifiedGameState(
				gamesRepo,
				demoUser,
				'kerb-racing',
				JSON.stringify({
					...base,
					records: {
						[trackId]: { bestLapSeconds: 40, medal: 'bronze', completedLaps: 1 }
					}
				})
			);
		await Promise.all([saveTrack(first.id), saveTrack(second.id)]);
		const latest = await loadUnifiedGameState(gamesRepo, demoUser, 'kerb-racing');
		expect(latest.ok && latest.doc.resumeSummary).toBe('2/4 Medals · 2 Laps');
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
});
