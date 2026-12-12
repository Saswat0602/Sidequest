import { MongoClient, type Collection, type Db } from 'mongodb';
import { getServerConfig, isRuntimeIndexSyncEnabled } from '#lib/server/config/env.js';
import { ensureSideQuestIndexes } from '#lib/server/db/index-specs.js';
import type {
	AuthTokenDoc,
	GameFlagDoc,
	GamePeriodScoreDoc,
	GameScoreDoc,
	GameStateDoc,
	GameTelemetryDailyDoc,
	GlobalRankingDoc,
	RateLimitDoc,
	RunTokenDoc,
	SessionDoc,
	SupportTicketDoc,
	UserDoc
} from '#lib/server/repositories/types.js';

export interface SideQuestCollections {
	readonly db: Db;
	readonly users: Collection<UserDoc>;
	readonly sessions: Collection<SessionDoc>;
	readonly authTokens: Collection<AuthTokenDoc>;
	readonly supportTickets: Collection<SupportTicketDoc>;
	readonly globalRankings: Collection<GlobalRankingDoc>;
	readonly gameStates: Collection<GameStateDoc>;
	readonly gameScores: Collection<GameScoreDoc>;
	readonly gamePeriodScores: Collection<GamePeriodScoreDoc>;
	readonly runTokens: Collection<RunTokenDoc>;
	readonly rateLimits: Collection<RateLimitDoc>;
	readonly gameFlags: Collection<GameFlagDoc>;
	readonly gameTelemetryDaily: Collection<GameTelemetryDailyDoc>;
}

const CLIENT_SYM = Symbol.for('side_quest_mongo_client');
const INDEXED_SYM = Symbol.for('side_quest_mongo_indexed');

export const SERVERLESS_MONGO_POOL_OPTIONS = {
	maxPoolSize: 5,
	minPoolSize: 0,
	maxIdleTimeMS: 30_000,
	connectTimeoutMS: 5_000,
	serverSelectionTimeoutMS: 5_000
} as const;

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

	const client = new MongoClient(uri, SERVERLESS_MONGO_POOL_OPTIONS);
	let promise: Promise<MongoClient> | null = null;

	const evictCache = (): void => {
		const current = g[CLIENT_SYM] as MongoCacheState | undefined;
		if (promise && current?.promise === promise) {
			delete g[CLIENT_SYM];
			delete g[INDEXED_SYM];
		}
	};

	client.once('close', evictCache);
	client.once('topologyClosed', evictCache);

	promise = client.connect().catch((err: unknown) => {
		evictCache();
		throw err;
	});
	g[CLIENT_SYM] = { uri, promise };
	return promise;
}

async function ensureIndexesInDevIfRequested(db: Db): Promise<void> {
	if (!isRuntimeIndexSyncEnabled()) return;

	const g = globalThis as Record<symbol, boolean | undefined>;
	if (g[INDEXED_SYM]) return;

	await ensureSideQuestIndexes(db);
	g[INDEXED_SYM] = true;
}

/**
 * Returns typed MongoDB collections or null cleanly when MONGODB_URI is not configured.
 * Skips runtime DDL index creation unless explicitly enabled outside production.
 */
export async function getMongoCollections(): Promise<SideQuestCollections | null> {
	const config = getServerConfig();
	if (!config.mongoUri) return null;

	const client = await getConnectedClient(config.mongoUri);
	const db = client.db(config.mongoDbName);
	await ensureIndexesInDevIfRequested(db);

	return {
		db,
		users: db.collection<UserDoc>('users'),
		sessions: db.collection<SessionDoc>('sessions'),
		authTokens: db.collection<AuthTokenDoc>('auth_tokens'),
		supportTickets: db.collection<SupportTicketDoc>('support_tickets'),
		globalRankings: db.collection<GlobalRankingDoc>('global_rankings'),
		gameStates: db.collection<GameStateDoc>('game_states'),
		gameScores: db.collection<GameScoreDoc>('game_scores'),
		gamePeriodScores: db.collection<GamePeriodScoreDoc>('game_period_scores'),
		runTokens: db.collection<RunTokenDoc>('run_tokens'),
		rateLimits: db.collection<RateLimitDoc>('rate_limits'),
		gameFlags: db.collection<GameFlagDoc>('game_flags'),
		gameTelemetryDaily: db.collection<GameTelemetryDailyDoc>('game_telemetry_daily')
	};
}

export type MongoReadinessStatus = 'disabled' | 'connected' | 'unreachable';

/**
 * Executes a lightweight MongoDB `ping` without running collection index synchronization.
 */
export async function pingMongoDatabase(timeoutMs = 2000): Promise<MongoReadinessStatus> {
	const config = getServerConfig();
	if (!config.mongoUri) return 'disabled';

	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const pingPromise = (async () => {
			const client = await getConnectedClient(config.mongoUri);
			await client.db(config.mongoDbName).command({ ping: 1 }, { timeoutMS: timeoutMs });
		})();
		void pingPromise.catch(() => undefined);

		const timeoutPromise = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new Error('MongoDB readiness ping timed out')), timeoutMs);
		});
		await Promise.race([pingPromise, timeoutPromise]);
		return 'connected';
	} catch {
		return 'unreachable';
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}
