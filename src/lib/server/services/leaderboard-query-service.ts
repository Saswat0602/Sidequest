import type {
	AccountOverviewResponse,
	GameResumeSummaryItem,
	GameScoreRow,
	GlobalPlayerRankSummary,
	GlobalRankingRow,
	LeaderboardPeriod,
	PlayerRankSummary,
	PublicUser
} from '#lib/platform/leaderboard/types.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import {
	GLOBAL_RANKING_VERSION,
	type GlobalLeaderboardRepository,
	type GlobalRankingBreakdown,
	type GlobalRankingDoc,
	type UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	encodeGameScoreCursor,
	encodeGlobalRankingCursor,
	getLeaderboardBucketKey
} from '#lib/server/services/game-sync-validation.js';

const MAX_WRITE_ATTEMPTS = 5;

export async function recomputeGlobalRanking(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser,
	gameSlug: string,
	plugin: GameServerPlugin
): Promise<boolean> {
	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
		const existing = await globalRepo.getUserRanking(user.id);
		const scores = await gamesRepo.listUserGameScores(user.id, gameSlug);
		const contribution = plugin.computeRankingContribution(scores);
		const perGamePoints: Record<string, number> = {
			...existing?.perGamePoints,
			[gameSlug]: contribution.arcadePoints
		};
		const perGameBreakdown: Record<string, GlobalRankingBreakdown> = {
			...existing?.perGameBreakdown,
			[gameSlug]: contribution
		};

		let arcadePoints = 0;
		let goldMedals = 0;
		let silverMedals = 0;
		let bronzeMedals = 0;
		let raceWins = 0;
		let gamesPlayed = 0;

		for (const [slugKey, pts] of Object.entries(perGamePoints)) {
			const entry = perGameBreakdown[slugKey];
			const effectivePts = entry?.arcadePoints ?? pts;
			arcadePoints += effectivePts;
			goldMedals += entry?.goldMedals ?? 0;
			silverMedals += entry?.silverMedals ?? 0;
			bronzeMedals += entry?.bronzeMedals ?? 0;
			raceWins += entry?.raceWins ?? 0;
			if (effectivePts > 0) gamesPlayed += 1;
		}

		const doc: GlobalRankingDoc = {
			rankingVersion: GLOBAL_RANKING_VERSION,
			revision: (existing?.revision ?? 0) + 1,
			userId: user.id,
			handle: user.handle,
			arcadePoints,
			goldMedals,
			silverMedals,
			bronzeMedals,
			raceWins,
			perGamePoints,
			perGameBreakdown,
			gamesPlayed,
			updatedAt: new Date()
		};
		if (await globalRepo.upsertRanking(doc, existing?.revision ?? null)) return true;
	}
	return false;
}

export async function queryUnifiedGameLeaderboard(input: {
	readonly gamesRepo: UnifiedGameRepository;
	readonly gameSlug: string;
	readonly boardKey: string;
	readonly period: LeaderboardPeriod;
	readonly limit: number;
	readonly cursor: string | null;
	readonly playerUserId?: string | null;
}): Promise<{
	readonly entries: readonly GameScoreRow[];
	readonly nextCursor: string | null;
	readonly playerRank?: PlayerRankSummary | null;
}> {
	const bucketKey =
		input.period === 'daily' || input.period === 'weekly'
			? getLeaderboardBucketKey(input.period)
			: undefined;

	const rows = await input.gamesRepo.getLeaderboard(
		input.gameSlug,
		input.boardKey,
		input.limit + 1,
		{
			period: input.period,
			bucketKey,
			cursor: input.cursor
		}
	);

	const hasMore = rows.length > input.limit;
	const entries = hasMore ? rows.slice(0, input.limit) : rows;
	const last = entries[entries.length - 1];
	const nextCursor =
		hasMore && last
			? encodeGameScoreCursor({
					sortKey: last.direction === 'asc' ? last.value : -last.value,
					userId: last.userId,
					rank: last.rank,
					updatedAtMs: Date.parse(last.updatedAt)
				})
			: null;

	const playerRank =
		input.playerUserId && input.gamesRepo.getPlayerRank
			? await input.gamesRepo.getPlayerRank(input.playerUserId, input.gameSlug, input.boardKey, {
					period: input.period,
					bucketKey
				})
			: undefined;

	return {
		entries,
		nextCursor,
		...(playerRank !== undefined ? { playerRank } : {})
	};
}

export async function queryGlobalLeaderboard(input: {
	readonly globalRepo: GlobalLeaderboardRepository;
	readonly limit: number;
	readonly cursor: string | null;
	readonly playerUserId?: string | null;
}): Promise<{
	readonly entries: readonly GlobalRankingRow[];
	readonly nextCursor: string | null;
	readonly playerRank?: GlobalPlayerRankSummary | null;
}> {
	const rows = await input.globalRepo.getTopRankings(input.limit + 1, { cursor: input.cursor });
	const hasMore = rows.length > input.limit;
	const entries = hasMore ? rows.slice(0, input.limit) : rows;
	const last = entries[entries.length - 1];
	const nextCursor =
		hasMore && last
			? encodeGlobalRankingCursor({
					arcadePoints: last.arcadePoints,
					raceWins: last.raceWins,
					userId: last.userId,
					rank: last.rank,
					updatedAtMs: Date.parse(last.updatedAt)
				})
			: null;

	const playerRank =
		input.playerUserId && input.globalRepo.getUserGlobalRank
			? await input.globalRepo.getUserGlobalRank(input.playerUserId)
			: undefined;

	return {
		entries,
		nextCursor,
		...(playerRank !== undefined ? { playerRank } : {})
	};
}

export async function fetchAccountOverview(
	gamesRepo: UnifiedGameRepository,
	globalRepo: GlobalLeaderboardRepository,
	user: PublicUser
): Promise<AccountOverviewResponse> {
	const [states, ranking] = await Promise.all([
		gamesRepo.listUserGameStates(user.id),
		globalRepo.getUserRanking(user.id)
	]);

	const summaries: Record<string, GameResumeSummaryItem> = {};
	for (const st of states) {
		summaries[st.gameSlug] = {
			gameSlug: st.gameSlug,
			resumeSummary: st.resumeSummary,
			updatedAt: st.updatedAt.toISOString(),
			...(st.metrics
				? {
						metrics: {
							...st.metrics,
							lastPlayed: st.updatedAt.toISOString()
						}
					}
				: {})
		};
	}

	return {
		online: true,
		user,
		summaries,
		globalPoints: ranking?.rankingVersion === GLOBAL_RANKING_VERSION ? ranking.arcadePoints : 0
	};
}
