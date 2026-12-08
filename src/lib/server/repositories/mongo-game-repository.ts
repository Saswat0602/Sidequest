import type { GameScoreRow } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type {
	GameScoreDoc,
	GameStateDoc,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';

export function createMongoGameRepository(cols: SideQuestCollections): UnifiedGameRepository {
	return {
		getGameState: (userId: string, gameSlug: string) =>
			cols.gameStates.findOne({ userId, gameSlug }),
		listUserGameStates: (userId: string) => cols.gameStates.find({ userId }).toArray(),
		saveGameState: async (doc: GameStateDoc) => {
			await cols.gameStates.updateOne(
				{ userId: doc.userId, gameSlug: doc.gameSlug },
				{ $set: doc },
				{ upsert: true }
			);
		},
		getUserScore: (userId: string, gameSlug: string, boardKey: string) =>
			cols.gameScores.findOne({ userId, gameSlug, boardKey }),
		listUserGameScores: (userId: string, gameSlug: string) =>
			cols.gameScores.find({ userId, gameSlug }).toArray(),
		upsertGameScore: async (doc: GameScoreDoc) => {
			await cols.gameScores.updateOne(
				{ userId: doc.userId, gameSlug: doc.gameSlug, boardKey: doc.boardKey },
				{ $set: doc },
				{ upsert: true }
			);
		},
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

