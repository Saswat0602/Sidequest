import type { GlobalRankingRow } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type {
	GlobalLeaderboardRepository,
	GlobalRankingDoc
} from '#lib/server/repositories/types.js';

export function createMongoGlobalRepository(
	cols: SideQuestCollections
): GlobalLeaderboardRepository {
	return {
		getUserRanking: (userId: string) => cols.globalRankings.findOne({ userId }),
		upsertRanking: async (doc: GlobalRankingDoc) => {
			await cols.globalRankings.updateOne({ userId: doc.userId }, { $set: doc }, { upsert: true });
		},
		getTopRankings: async (limit: number): Promise<GlobalRankingRow[]> => {
			const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
			const docs = await cols.globalRankings
				.find({})
				.sort({ arcadePoints: -1, raceWins: -1, updatedAt: 1 })
				.limit(safeLimit)
				.toArray();

			return docs.map((d, idx) => ({
				rank: idx + 1,
				userId: d.userId,
				handle: d.handle,
				arcadePoints: d.arcadePoints,
				goldMedals: d.goldMedals,
				silverMedals: d.silverMedals,
				bronzeMedals: d.bronzeMedals,
				raceWins: d.raceWins,
				gamesPlayed: d.gamesPlayed ?? (d.arcadePoints > 0 ? 1 : 0),
				updatedAt: d.updatedAt.toISOString()
			}));
		}
	};
}
