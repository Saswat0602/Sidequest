import { MongoClient, type Db } from 'mongodb';
import { getServerConfig, isRuntimeIndexSyncEnabled } from '#lib/server/config/env.js';
import { ensureSideQuestIndexes } from '#lib/server/db/index-specs.js';
import {
	bindMongoCollections,
	type SideQuestCollections
} from '#lib/server/db/mongo-collections.js';

export type { SideQuestCollections } from '#lib/server/db/mongo-collections.js';

const CLIENT_SYM = Symbol.for('side_quest_mongo_client');
const TELEMETRY_SYM = Symbol.for('side_quest_telemetry_client');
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

async function getConnectedClient(uri: string, pool = CLIENT_SYM): Promise<MongoClient> {
	const g = globalThis as Record<symbol, MongoCacheState | boolean | undefined>;
	const existing = g[pool] as MongoCacheState | undefined;
	if (existing && existing.uri === uri) {
		return existing.promise;
	}

	const client = new MongoClient(
		uri,
		pool === TELEMETRY_SYM
			? { ...SERVERLESS_MONGO_POOL_OPTIONS, maxPoolSize: 1, waitQueueTimeoutMS: 250 }
			: SERVERLESS_MONGO_POOL_OPTIONS
	);
	let promise: Promise<MongoClient> | null = null;

	const evictCache = (): void => {
		const current = g[pool] as MongoCacheState | undefined;
		if (promise && current?.promise === promise) {
			delete g[pool];
			if (pool === CLIENT_SYM) delete g[INDEXED_SYM];
		}
	};

	client.once('close', evictCache);
	client.once('topologyClosed', evictCache);

	promise = client.connect().catch((err: unknown) => {
		evictCache();
		throw err;
	});
	g[pool] = { uri, promise };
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
	return bindMongoCollections(db);
}

export async function getTelemetryCollection() {
	const config = getServerConfig();
	if (!config.mongoUri) return null;
	const client = await getConnectedClient(config.mongoUri, TELEMETRY_SYM);
	return bindMongoCollections(client.db(config.mongoDbName)).gameTelemetryDaily;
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
