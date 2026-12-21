import type { ClientSession, Filter } from 'mongodb';
import type { GlobalPlayerRankSummary, GlobalRankingRow } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import {
	GLOBAL_RANKING_VERSION,
	type GlobalLeaderboardQueryOptions,
	type GlobalLeaderboardRepository,
	type GlobalRankingDoc
} from '#lib/server/repositories/types.js';
import { decodeGlobalRankingCursor } from '#lib/server/services/game-sync-validation.js';

import { tryRevisionWrite } from './mongo-revision-write.js';

export function createMongoGlobalRepository(
	cols: SideQuestCollections,
	session?: ClientSession
): GlobalLeaderboardRepository {
	return {
		getUserRanking: (userId: string) => cols.globalRankings.findOne({ userId }, { session }),
		upsertRanking: (doc: GlobalRankingDoc, previousRevision) =>
			tryRevisionWrite(
				cols.globalRankings.updateOne(
					{ userId: doc.userId, revision: previousRevision ?? { $exists: false } },
					{ $set: doc },
					{ upsert: previousRevision === null, session }
				),
				!session
			),
		getTopRankings: async (
			limit: number,
			options: GlobalLeaderboardQueryOptions = {}
		): Promise<GlobalRankingRow[]> => {
			const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
			const baseFilter: Filter<GlobalRankingDoc> = {
				rankingVersion: GLOBAL_RANKING_VERSION,
				arcadePoints: { $gt: 0 }
			};

			const decoded = decodeGlobalRankingCursor(options.cursor);
			const cursor = decoded.ok ? decoded.data : null;
			const queryFilter: Filter<GlobalRankingDoc> = cursor
				? {
						$and: [
							baseFilter,
							{
								$or: [
									{ arcadePoints: { $lt: cursor.arcadePoints } },
									{ arcadePoints: cursor.arcadePoints, raceWins: { $lt: cursor.raceWins } },
									{
										arcadePoints: cursor.arcadePoints,
										raceWins: cursor.raceWins,
										updatedAt: { $gt: new Date(cursor.updatedAtMs) }
									}
								]
							}
						]
					}
				: baseFilter;

			const docs = await cols.globalRankings
				.find(queryFilter)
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
		},
		getUserGlobalRank: async (userId: string): Promise<GlobalPlayerRankSummary | null> => {
			const own = await cols.globalRankings.findOne({
				userId,
				rankingVersion: GLOBAL_RANKING_VERSION,
				arcadePoints: { $gt: 0 }
			});
			if (!own) return null;

			const aheadCount = await cols.globalRankings.countDocuments({
				rankingVersion: GLOBAL_RANKING_VERSION,
				arcadePoints: { $gt: 0 },
				$or: [
					{ arcadePoints: { $gt: own.arcadePoints } },
					{ arcadePoints: own.arcadePoints, raceWins: { $gt: own.raceWins } },
					{
						arcadePoints: own.arcadePoints,
						raceWins: own.raceWins,
						updatedAt: { $lt: own.updatedAt }
					}
				]
			});
			return {
				rank: aheadCount + 1,
				arcadePoints: own.arcadePoints
			};
		}
	};
}
