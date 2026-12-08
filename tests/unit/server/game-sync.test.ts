import { describe, expect, it } from 'vitest';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type {
	GameScoreRow,
	GlobalRankingRow,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import { getGameServerPlugin, listRegisteredGameSlugs } from '#lib/server/games/registry.js';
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
		saveGameState: (doc) => {
			states.set(`${doc.userId}:${doc.gameSlug}`, doc);
			return Promise.resolve();
		},
		getUserScore: (userId, gameSlug, boardKey) =>
			Promise.resolve(scores.get(`${userId}:${gameSlug}:${boardKey}`) ?? null),
		listUserGameScores: (userId, gameSlug) =>
			Promise.resolve(
				Array.from(scores.values()).filter((s) => s.userId === userId && s.gameSlug === gameSlug)
			),
		upsertGameScore: (doc) => {
			scores.set(`${doc.userId}:${doc.gameSlug}:${doc.boardKey}`, doc);
			return Promise.resolve();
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
		upsertRanking: (doc) => {
			rankings.set(doc.userId, doc);
			return Promise.resolve();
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
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();
		const hugeJson = JSON.stringify({ pad: 'x'.repeat(70 * 1024) });
		const res = await syncUnifiedGameState(
			gamesRepo,
			globalRepo,
			demoUser,
			'kerb-racing',
			hugeJson
		);
		expect(res.ok).toBe(false);
		if (!res.ok) {
			expect(res.status).toBe(413);
		}
	});

	it('merges incoming state with cloud state, computes resumeSummary, and updates overview + global ranking', async () => {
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
			globalRepo,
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
			globalRepo,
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
		expect(overview.globalPoints).toBe(65); // silver (55) + completed laps (10)
		expect(overview.summaries['kerb-racing']?.resumeSummary).toBe('1/4 Medals · 5 Laps');
	});

	it('validates physical lap bounds and ranks unified game scores + multi-game perGamePoints rollup', async () => {
		const { gamesRepo, globalRepo } = createInMemoryUnifiedRepos();

		// Pre-seed another game's points on global ranking to confirm cross-game point rollup works
		await globalRepo.upsertRanking({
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
		});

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
		expect(rankings[0]?.arcadePoints).toBe(290); // 250 from cyber-drift + 40 win bonus from kerb-racing
		expect(rankings[0]?.gamesPlayed).toBe(2);
	});
});
