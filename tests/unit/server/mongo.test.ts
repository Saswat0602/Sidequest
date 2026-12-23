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
		expect(summary.collectionCount).toBe(14);
		expect(recordedIndexCalls.find((c) => c.collection === 'game_telemetry_daily')).toMatchObject({
			key: { updatedAt: 1 },
			options: { expireAfterSeconds: 90 * 86400 }
		});
		expect(recordedIndexCalls).toHaveLength(SIDEQUEST_INDEX_SPECS.length);
		expect(recordedIndexCalls.find((c) => c.collection === 'score_receipts')).toMatchObject({
			key: { userId: 1, gameSlug: 1, submissionId: 1 },
			options: { unique: true }
		});

		const runTokenCalls = recordedIndexCalls.filter((c) => c.collection === 'run_tokens');
		expect(runTokenCalls).toHaveLength(3);
		expect(runTokenCalls.some((c) => c.options?.unique === true)).toBe(true);
		expect(runTokenCalls.some((c) => c.options?.expireAfterSeconds === 0)).toBe(true);

		const periodScoreCalls = recordedIndexCalls.filter(
			(c) => c.collection === 'game_period_scores'
		);
		expect(periodScoreCalls).toHaveLength(4);
		expect(periodScoreCalls.some((c) => c.options?.unique === true)).toBe(true);
		expect(periodScoreCalls.some((c) => c.options?.expireAfterSeconds === 0)).toBe(true);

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

	it('projects out large state blobs in listUserGameStates and migrates v1 rankings + legacy metrics', async () => {
		const { createMongoGameRepository } =
			await import('#lib/server/repositories/mongo-game-repository.js');
		const { migrateSideQuestDatabase } = await import('#lib/server/db/migrations.js');
		const findCalls: Array<{ filter: unknown; options: unknown }> = [];
		const fakeCols = {
			gameStates: {
				find: (filter: unknown, options?: unknown) => {
					findCalls.push({ filter, options });
					return {
						toArray: () =>
							Promise.resolve([
								{
									userId: 'u1',
									gameSlug: 'ping-pong',
									schemaVersion: 1,
									resumeSummary: '1 solo wins',
									updatedAt: new Date()
								}
							])
					};
				}
			}
		} as unknown as Parameters<typeof createMongoGameRepository>[0];

		const repo = createMongoGameRepository(fakeCols);
		const summaries = await repo.listUserGameStates('u1');
		expect(summaries).toHaveLength(1);
		expect(findCalls[0]).toEqual({
			filter: { userId: 'u1' },
			options: { projection: { state: 0 } }
		});

		const rankingDocs: Array<Record<string, unknown>> = [
			{
				userId: 'legacy-u1',
				handle: 'Legacy',
				arcadePoints: 120,
				goldMedals: 1,
				silverMedals: 0,
				bronzeMedals: 0,
				raceWins: 1
			}
		];
		const stateDocs: Array<Record<string, unknown>> = [
			{
				userId: 'legacy-u1',
				gameSlug: 'ping-pong',
				schemaVersion: 1,
				resumeSummary: '1 solo wins · Best rally 9',
				state: { schemaVersion: 1, bestRally: 9, soloWins: 1, recentWinIds: [] },
				updatedAt: new Date()
			}
		];

		const targets = {
			globalRankings: {
				find: () => ({ toArray: () => Promise.resolve(rankingDocs) }),
				updateOne: (filter: { userId: string }, update: { $set: Record<string, unknown> }) => {
					const target = rankingDocs.find((d) => d.userId === filter.userId);
					if (target) Object.assign(target, update.$set);
					return Promise.resolve({ modifiedCount: target ? 1 : 0 });
				}
			},
			gameStates: {
				find: () => ({ toArray: () => Promise.resolve(stateDocs) }),
				updateOne: (
					filter: { userId: string; gameSlug: string },
					update: { $set: Record<string, unknown> }
				) => {
					const target = stateDocs.find(
						(d) => d.userId === filter.userId && d.gameSlug === filter.gameSlug
					);
					if (target) Object.assign(target, update.$set);
					return Promise.resolve({ modifiedCount: target ? 1 : 0 });
				}
			}
		} as unknown as Parameters<typeof migrateSideQuestDatabase>[0];

		const dryReport = await migrateSideQuestDatabase(targets, { dryRun: true });
		expect(dryReport).toEqual({
			dryRun: true,
			matchedRankings: 1,
			upgradedRankings: 0,
			matchedGameStates: 1,
			backfilledMetrics: 0
		});
		expect(rankingDocs[0].rankingVersion).toBeUndefined();

		const liveReport = await migrateSideQuestDatabase(targets, { dryRun: false });
		expect(liveReport).toEqual({
			dryRun: false,
			matchedRankings: 1,
			upgradedRankings: 1,
			matchedGameStates: 1,
			backfilledMetrics: 1
		});
		expect(rankingDocs[0].rankingVersion).toBe(2);
		expect(rankingDocs[0].gamesPlayed).toBe(1);
		expect(stateDocs[0].metrics).toMatchObject({ bestScore: '9 rally', plays: 1 });
	});
});
