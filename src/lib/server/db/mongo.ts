import { MongoClient, type Collection, type Db } from 'mongodb';
import { getServerConfig } from '#lib/server/config/env.js';
import type {
	GameScoreDoc,
	GameStateDoc,
	GlobalRankingDoc,
	KerbCareerDoc,
	KerbTrackRecordDoc,
	SessionDoc,
	UserDoc
} from '#lib/server/repositories/types.js';

export interface SideQuestCollections {
	readonly db: Db;
	readonly users: Collection<UserDoc>;
	readonly sessions: Collection<SessionDoc>;
	readonly globalRankings: Collection<GlobalRankingDoc>;
	readonly gameStates: Collection<GameStateDoc>;
	readonly gameScores: Collection<GameScoreDoc>;
	readonly kerbCareer: Collection<KerbCareerDoc>;
	readonly kerbRecords: Collection<KerbTrackRecordDoc>;
}

const CLIENT_SYM = Symbol.for('side_quest_mongo_client');
const INDEXED_SYM = Symbol.for('side_quest_mongo_indexed');

interface MongoCacheState {
	uri: string;
	promise: Promise<MongoClient>;
}

async function getConnectedClient(uri: string): Promise<MongoClient> {
	const g = globalThis as Record<symbol, MongoCacheState | boolean | undefined>;
	const existing = g[CLIENT_SYM] as MongoCacheState | undefined;
	if (existing && existing.uri === uri) {
		return existing.promise;
	}

	const client = new MongoClient(uri, {
		maxPoolSize: 10,
		serverSelectionTimeoutMS: 8000
	});
	const promise = client.connect().catch((err: unknown) => {
		delete g[CLIENT_SYM];
		throw err;
	});
	g[CLIENT_SYM] = { uri, promise };
	return promise;
}

async function ensureIndexesOnce(collections: SideQuestCollections): Promise<void> {
	const g = globalThis as Record<symbol, boolean | undefined>;
	if (g[INDEXED_SYM]) return;

	await Promise.all([
		collections.users.createIndex({ handleLower: 1 }, { unique: true }),
		collections.users.createIndex(
			{ googleSubHash: 1 },
			{ unique: true, partialFilterExpression: { googleSubHash: { $type: 'string' } } }
		),
		collections.users.createIndex(
			{ emailHash: 1 },
			{ unique: true, partialFilterExpression: { emailHash: { $type: 'string' } } }
		),
		collections.sessions.createIndex({ tokenHash: 1 }, { unique: true }),
		collections.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
		collections.globalRankings.createIndex({ userId: 1 }, { unique: true }),
		collections.globalRankings.createIndex({ arcadePoints: -1, updatedAt: 1 }),
		collections.gameStates.createIndex({ userId: 1, gameSlug: 1 }, { unique: true }),
		collections.gameScores.createIndex({ userId: 1, gameSlug: 1, boardKey: 1 }, { unique: true }),
		collections.gameScores.createIndex({ gameSlug: 1, boardKey: 1, sortKey: 1, updatedAt: 1 }),
		collections.kerbCareer.createIndex({ userId: 1 }, { unique: true }),
		collections.kerbRecords.createIndex({ userId: 1, trackId: 1, mode: 1 }, { unique: true }),
		collections.kerbRecords.createIndex({ trackId: 1, mode: 1, bestLapMs: 1 })
	]);

	g[INDEXED_SYM] = true;
}

/**
 * Returns typed MongoDB collections or null cleanly when MONGODB_URI is not configured.
 */
export async function getMongoCollections(): Promise<SideQuestCollections | null> {
	const config = getServerConfig();
	if (!config.mongoUri) return null;

	const client = await getConnectedClient(config.mongoUri);
	const db = client.db(config.mongoDbName);
	const collections: SideQuestCollections = {
		db,
		users: db.collection<UserDoc>('users'),
		sessions: db.collection<SessionDoc>('sessions'),
		globalRankings: db.collection<GlobalRankingDoc>('global_rankings'),
		gameStates: db.collection<GameStateDoc>('game_states'),
		gameScores: db.collection<GameScoreDoc>('game_scores'),
		kerbCareer: db.collection<KerbCareerDoc>('kerb_racing_career'),
		kerbRecords: db.collection<KerbTrackRecordDoc>('kerb_racing_records')
	};
	await ensureIndexesOnce(collections);
	return collections;
}
