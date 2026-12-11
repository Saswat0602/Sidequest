import type { GameScoreRow } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type {
	GameScoreDoc,
	GameStateDoc,
	RunTokenRepository,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';

import { isMongoDuplicateKeyError, tryRevisionWrite } from './mongo-revision-write.js';

export function createMongoRunTokenRepository(cols: SideQuestCollections): RunTokenRepository {
	return {
		consumeRunIdOnce: async ({ runId, userId, gameSlug, expiresAt }) => {
			try {
				await cols.runTokens.insertOne({
					_id: runId,
					runId,
					userId,
					gameSlug,
					expiresAt,
					consumedAt: new Date()
				});
				return true;
			} catch (err: unknown) {
				if (isMongoDuplicateKeyError(err)) return false;
				throw err;
			}
		},
		releaseRunId: async (runId: string) => {
			await cols.runTokens.deleteOne({ _id: runId });
		}
	};
}

export function createMongoGameRepository(cols: SideQuestCollections): UnifiedGameRepository {
	return {
		getGameState: (userId: string, gameSlug: string) =>
			cols.gameStates.findOne({ userId, gameSlug }),
		listUserGameStates: (userId: string) => cols.gameStates.find({ userId }).toArray(),
		saveGameState: (doc: GameStateDoc, previousRevision) =>
			tryRevisionWrite(
				cols.gameStates.updateOne(
					{
						userId: doc.userId,
						gameSlug: doc.gameSlug,
						revision: previousRevision ?? { $exists: false }
					},
					{ $set: doc },
					{ upsert: previousRevision === null }
				)
			),
		getUserScore: (userId: string, gameSlug: string, boardKey: string) =>
			cols.gameScores.findOne({ userId, gameSlug, boardKey }),
		listUserGameScores: (userId: string, gameSlug: string) =>
			cols.gameScores.find({ userId, gameSlug }).toArray(),
		upsertGameScore: (doc: GameScoreDoc, previousRevision) =>
			tryRevisionWrite(
				cols.gameScores.updateOne(
					{
						userId: doc.userId,
						gameSlug: doc.gameSlug,
						boardKey: doc.boardKey,
						revision: previousRevision ?? { $exists: false }
					},
					{ $set: doc },
					{ upsert: previousRevision === null }
				)
			),
		getLeaderboard: async (
			gameSlug: string,
			boardKey: string,
			limit: number
		): Promise<GameScoreRow[]> => {
			const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
			const docs = await cols.gameScores
				.find({ gameSlug, boardKey })
				.sort({ sortKey: 1, updatedAt: 1 })
				.limit(safeLimit)
				.toArray();

			return docs.map((d, idx) => ({
				rank: idx + 1,
				userId: d.userId,
				handle: d.handle,
				gameSlug: d.gameSlug,
				boardKey: d.boardKey,
				direction: d.direction,
				value: d.value,
				formattedValue: d.formattedValue,
				meta: d.meta,
				updatedAt: d.updatedAt.toISOString()
			}));
		}
	};
}
