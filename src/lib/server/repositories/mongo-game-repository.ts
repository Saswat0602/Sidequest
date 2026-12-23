import { countAhead } from './rank-count.js';
import type { ClientSession, Collection, Filter } from 'mongodb';
import type { GameScoreRow, PlayerRankSummary } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type {
	GamePeriodScoreDoc,
	GameScoreDoc,
	GameStateDoc,
	GameStateSummary,
	LeaderboardPeriodBucket,
	LeaderboardQueryOptions,
	RunTokenRepository,
	UnifiedGameRepository
} from '#lib/server/repositories/types.js';
import {
	decodeGameScoreCursor,
	type GameScoreCursor,
	getLeaderboardBucketKey
} from '#lib/server/services/game-sync-validation.js';

import { isMongoDuplicateKeyError, tryRevisionWrite } from './mongo-revision-write.js';

const scoreProjection = {
	_id: 0,
	userId: 1,
	handle: 1,
	gameSlug: 1,
	boardKey: 1,
	direction: 1,
	value: 1,
	formattedValue: 1,
	meta: 1,
	updatedAt: 1
};

function mapScoreRows(docs: readonly GameScoreDoc[], rankOffset = 0): GameScoreRow[] {
	return docs.map((d, idx) => ({
		rank: rankOffset + idx + 1,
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

async function computeRankInCollection<TDoc extends GameScoreDoc>(
	db: SideQuestCollections['db'],
	col: Collection<TDoc>,
	scope: Filter<TDoc>,
	userId: string
): Promise<PlayerRankSummary | null> {
	const own = await col.findOne(
		{ ...scope, userId },
		{ projection: { _id: 0, sortKey: 1, value: 1, formattedValue: 1, updatedAt: 1 } }
	);
	if (!own) return null;
	const aheadFilter: Filter<GameScoreDoc> = {
		$or: [
			{ sortKey: { $lt: own.sortKey } },
			{ sortKey: own.sortKey, updatedAt: { $lt: own.updatedAt } },
			{ sortKey: own.sortKey, updatedAt: own.updatedAt, userId: { $lt: userId } }
		]
	};
	const aheadCount = await countAhead<TDoc>(db, col, { ...scope, ...aheadFilter });
	return {
		rank: aheadCount + 1,
		value: own.value,
		formattedValue: own.formattedValue,
		updatedAt: own.updatedAt.toISOString()
	};
}

function buildCursorCondition(cursor: GameScoreCursor): Filter<GameScoreDoc> {
	const { sortKey, updatedAtMs, userId } = cursor;
	const updatedAt = new Date(updatedAtMs);
	const after: Filter<GameScoreDoc>[] = [
		{ sortKey: { $gt: sortKey } },
		{ sortKey, updatedAt: { $gt: updatedAt } }
	];
	if (userId) after.push({ sortKey, updatedAt, userId: { $gt: userId } });
	return { $or: after };
}

export function createMongoRunTokenRepository(
	cols: SideQuestCollections,
	session?: ClientSession
): RunTokenRepository {
	return {
		consumeRunIdOnce: async ({ runId, userId, gameSlug, expiresAt }) => {
			if (session && (await cols.runTokens.findOne({ _id: runId }, { session }))) return false;
			try {
				await cols.runTokens.insertOne(
					{
						_id: runId,
						runId,
						userId,
						gameSlug,
						expiresAt,
						consumedAt: new Date()
					},
					{ session }
				);
				return true;
			} catch (err: unknown) {
				if (!session && isMongoDuplicateKeyError(err)) return false;
				throw err;
			}
		},
		releaseRunId: async (runId: string) => {
			await cols.runTokens.deleteOne({ _id: runId }, { session });
		}
	};
}

export function createMongoGameRepository(
	cols: SideQuestCollections,
	session?: ClientSession
): UnifiedGameRepository {
	return {
		getProgressWrite: (userId, gameSlug, streamId) =>
			cols.progressWrites.findOne({ userId, gameSlug, streamId }, { session }),
		async saveProgressWrite(write) {
			const { userId, gameSlug, streamId } = write;
			await cols.progressWrites.updateOne(
				{ userId, gameSlug, streamId },
				{ $set: write },
				{ session, upsert: true }
			);
		},
		getGameState: (userId: string, gameSlug: string) =>
			cols.gameStates.findOne({ userId, gameSlug }, { session }),
		listUserGameStates: (userId: string) =>
			cols.gameStates
				.find<GameStateSummary>({ userId }, { projection: { state: 0 }, session })
				.toArray(),
		saveGameState: (doc: GameStateDoc, previousRevision) =>
			tryRevisionWrite(
				cols.gameStates.updateOne(
					{
						userId: doc.userId,
						gameSlug: doc.gameSlug,
						revision: previousRevision ?? { $exists: false }
					},
					{ $set: doc },
					{ upsert: previousRevision === null, session }
				),
				!session
			),
		getUserScore: (userId: string, gameSlug: string, boardKey: string) =>
			cols.gameScores.findOne({ userId, gameSlug, boardKey }, { session }),
		listUserGameScores: (userId: string, gameSlug: string) =>
			cols.gameScores.find({ userId, gameSlug }, { session }).toArray(),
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
					{ upsert: previousRevision === null, session }
				),
				!session
			),
		getUserPeriodScore: (
			userId: string,
			gameSlug: string,
			boardKey: string,
			period: LeaderboardPeriodBucket,
			bucketKey: string
		) =>
			cols.gamePeriodScores.findOne({ userId, gameSlug, boardKey, period, bucketKey }, { session }),
		upsertPeriodScore: (doc: GamePeriodScoreDoc, previousRevision) =>
			tryRevisionWrite(
				cols.gamePeriodScores.updateOne(
					{
						userId: doc.userId,
						gameSlug: doc.gameSlug,
						boardKey: doc.boardKey,
						period: doc.period,
						bucketKey: doc.bucketKey,
						revision: previousRevision ?? { $exists: false }
					},
					{ $set: doc },
					{ upsert: previousRevision === null, session }
				),
				!session
			),
		getLeaderboard: async (
			gameSlug: string,
			boardKey: string,
			limit: number,
			options: LeaderboardQueryOptions = {}
		): Promise<GameScoreRow[]> => {
			const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
			const period = options.period ?? 'all-time';
			const decoded = decodeGameScoreCursor(options.cursor);
			const cursor = decoded.ok ? decoded.data : null;
			const cursorCondition = cursor ? buildCursorCondition(cursor) : null;

			if (period === 'daily' || period === 'weekly') {
				const bucketKey = options.bucketKey ?? getLeaderboardBucketKey(period);
				const baseFilter: Filter<GamePeriodScoreDoc> = {
					gameSlug,
					boardKey,
					period,
					bucketKey
				};
				const queryFilter: Filter<GamePeriodScoreDoc> = cursorCondition
					? { $and: [baseFilter, cursorCondition] }
					: baseFilter;
				const docs = await cols.gamePeriodScores
					.find(queryFilter, { session, projection: scoreProjection })
					.sort({ sortKey: 1, updatedAt: 1, userId: 1 })
					.limit(safeLimit)
					.toArray();
				return mapScoreRows(docs, cursor?.rank);
			}

			const baseFilter: Filter<GameScoreDoc> = { gameSlug, boardKey };
			const queryFilter: Filter<GameScoreDoc> = cursorCondition
				? { $and: [baseFilter, cursorCondition] }
				: baseFilter;
			const docs = await cols.gameScores
				.find(queryFilter, { session, projection: scoreProjection })
				.sort({ sortKey: 1, updatedAt: 1, userId: 1 })
				.limit(safeLimit)
				.toArray();
			return mapScoreRows(docs, cursor?.rank);
		},
		getPlayerRank: (
			userId: string,
			gameSlug: string,
			boardKey: string,
			options = {}
		): Promise<PlayerRankSummary | null> => {
			const period = options.period ?? 'all-time';
			if (period === 'daily' || period === 'weekly') {
				const bucketKey = options.bucketKey ?? getLeaderboardBucketKey(period);
				return computeRankInCollection(
					cols.db,
					cols.gamePeriodScores,
					{ gameSlug, boardKey, period, bucketKey },
					userId
				);
			}
			return computeRankInCollection(cols.db, cols.gameScores, { gameSlug, boardKey }, userId);
		}
	};
}
