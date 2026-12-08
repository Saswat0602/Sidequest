import type { GlobalRankingRow } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import {
	GLOBAL_RANKING_VERSION,
	type GlobalLeaderboardRepository,
	type GlobalRankingDoc
} from '#lib/server/repositories/types.js';

import { tryRevisionWrite } from './mongo-revision-write.js';

export function createMongoGlobalRepository(
	cols: SideQuestCollections
): GlobalLeaderboardRepository {
	return {
		getUserRanking: (userId: string) => cols.globalRankings.findOne({ userId }),
		upsertRanking: (doc: GlobalRankingDoc, previousRevision) =>
			tryRevisionWrite(
				cols.globalRankings.updateOne(
					{ userId: doc.userId, revision: previousRevision ?? { $exists: false } },
					{ $set: doc },
					{ upsert: previousRevision === null }
				)
			),
		getTopRankings: async (limit: number): Promise<GlobalRankingRow[]> => {
			const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
			const docs = await cols.globalRankings
				.find({ rankingVersion: GLOBAL_RANKING_VERSION, arcadePoints: { $gt: 0 } })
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
