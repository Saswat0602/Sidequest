import { EventEmitter } from 'node:events';
import type { CreateIndexesOptions, Db, IndexSpecification } from 'mongodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockEnv = {
	NODE_ENV: 'development',
	VERCEL: '',
	VERCEL_ENV: '',
	ENABLE_RUNTIME_INDEX_SYNC: '',
	APP_ORIGIN: '',
	MONGODB_URI: 'mongodb://127.0.0.1:27017/side_quest_test',
	MONGODB_DB_NAME: 'side_quest_test',
	AUTH_SESSION_SECRET: 's'.repeat(32),
	AUTH_ENCRYPTION_KEY: 'e'.repeat(32),
	GOOGLE_CLIENT_ID: '',
	GOOGLE_CLIENT_SECRET: '',
	TURNSTILE_SECRET_KEY: '',
	SMTP_HOST: '',
	SMTP_PORT: '587',
	SMTP_USER: '',
	SMTP_PASS: '',
	SMTP_FROM: '',
	LEGAL_OPERATOR_NAME: '',
	LEGAL_CONTACT_EMAIL: '',
	LEGAL_GOVERNING_LAW: '',
	SENTRY_DSN: '',
	APP_VERSION: '',
	DISABLED_GAMES: ''
};

interface RecordedIndexCall {
	readonly collection: string;
	readonly key: IndexSpecification;
	readonly options: CreateIndexesOptions | undefined;
}

const recordedIndexCalls: RecordedIndexCall[] = [];
const createdClients: FakeMongoClient[] = [];
const constructorOptions: Array<Record<string, unknown> | undefined> = [];

class FakeMongoClient extends EventEmitter {
	constructor(
		public readonly uri: string,
		public readonly options?: Record<string, unknown>
	) {
		super();
		createdClients.push(this);
		constructorOptions.push(options);
	}

	connect(): Promise<this> {
		return Promise.resolve(this);
	}

	db(name: string): Db {
		const fakeDb = {
			databaseName: name,
			command: () => Promise.resolve({ ok: 1 }),
			collection: (collectionName: string) => ({
				createIndex: (key: IndexSpecification, options?: CreateIndexesOptions) => {
					recordedIndexCalls.push({ collection: collectionName, key, options });
					return Promise.resolve(`${collectionName}_idx`);
				}
			})
		};
		return fakeDb as unknown as Db;
	}
}

vi.mock('$app/env/private', () => mockEnv);
vi.mock('mongodb', () => ({
	MongoClient: FakeMongoClient
}));

function resetMongoCache(): void {
	const g = globalThis as Record<symbol, unknown>;
	delete g[Symbol.for('side_quest_mongo_client')];
	delete g[Symbol.for('side_quest_mongo_indexed')];
}

describe('serverless MongoDB pooling, cache eviction, and out-of-band index sync', () => {
	beforeEach(() => {
		recordedIndexCalls.length = 0;
		createdClients.length = 0;
		constructorOptions.length = 0;
		mockEnv.NODE_ENV = 'development';
		mockEnv.VERCEL = '';
		mockEnv.VERCEL_ENV = '';
		mockEnv.ENABLE_RUNTIME_INDEX_SYNC = '';
		resetMongoCache();
		vi.resetModules();
	});

	it('uses conservative serverless pool limits and skips runtime createIndex DDL by default', async () => {
		const { getMongoCollections, SERVERLESS_MONGO_POOL_OPTIONS } =
			await import('#lib/server/db/mongo.js');

		expect(SERVERLESS_MONGO_POOL_OPTIONS.maxPoolSize).toBeLessThanOrEqual(5);
		expect(SERVERLESS_MONGO_POOL_OPTIONS.minPoolSize).toBe(0);
		expect(SERVERLESS_MONGO_POOL_OPTIONS.maxIdleTimeMS).toBeLessThanOrEqual(60_000);

		const cols = await getMongoCollections();
		expect(cols).not.toBeNull();
		expect(constructorOptions[0]).toEqual(SERVERLESS_MONGO_POOL_OPTIONS);
		expect(recordedIndexCalls).toHaveLength(0);
	});

	it('never executes runtime DDL in production even if ENABLE_RUNTIME_INDEX_SYNC=true', async () => {
		mockEnv.NODE_ENV = 'production';
		mockEnv.VERCEL_ENV = 'production';
		mockEnv.ENABLE_RUNTIME_INDEX_SYNC = 'true';

		const { getMongoCollections } = await import('#lib/server/db/mongo.js');
		await getMongoCollections();

		expect(recordedIndexCalls).toHaveLength(0);
	});

	it('pings MongoDB cleanly without triggering createIndex DDL even when runtime sync is enabled', async () => {
		mockEnv.ENABLE_RUNTIME_INDEX_SYNC = 'true';
		const { pingMongoDatabase } = await import('#lib/server/db/mongo.js');

		expect(await pingMongoDatabase(500)).toBe('connected');
		expect(recordedIndexCalls).toHaveLength(0);
	});

	it('evicts cached client singleton when topology/socket close fires', async () => {
		const { getMongoCollections } = await import('#lib/server/db/mongo.js');

		await getMongoCollections();
		await getMongoCollections();
		expect(createdClients).toHaveLength(1);

		createdClients[0].emit('close');
		await getMongoCollections();
		expect(createdClients).toHaveLength(2);
	});

	it('syncs all collection indexes idempotently via ensureSideQuestIndexes including support_tickets TTL and lookup keys', async () => {
		const { ensureSideQuestIndexes, SIDEQUEST_INDEX_SPECS } =
			await import('#lib/server/db/index-specs.js');
		const fakeDb = new FakeMongoClient(mockEnv.MONGODB_URI).db(mockEnv.MONGODB_DB_NAME);

		const summary = await ensureSideQuestIndexes(fakeDb);

		expect(summary.indexCount).toBe(SIDEQUEST_INDEX_SPECS.length);
		expect(summary.collectionCount).toBe(10);
		expect(recordedIndexCalls).toHaveLength(SIDEQUEST_INDEX_SPECS.length);

		const runTokenCalls = recordedIndexCalls.filter((c) => c.collection === 'run_tokens');
		expect(runTokenCalls).toHaveLength(3);
		expect(runTokenCalls.some((c) => c.options?.unique === true)).toBe(true);
		expect(runTokenCalls.some((c) => c.options?.expireAfterSeconds === 0)).toBe(true);

		const supportCalls = recordedIndexCalls.filter((c) => c.collection === 'support_tickets');
		expect(supportCalls).toHaveLength(4);
		expect(supportCalls.some((c) => 'userId' in (c.key as Record<string, unknown>))).toBe(true);
		expect(supportCalls.some((c) => 'replyEmailHash' in (c.key as Record<string, unknown>))).toBe(
			true
		);
		expect(
			supportCalls.some(
				(c) =>
					'createdAt' in (c.key as Record<string, unknown>) &&
					typeof c.options?.expireAfterSeconds === 'number' &&
					c.options.expireAfterSeconds > 0
			)
		).toBe(true);
	});
});
