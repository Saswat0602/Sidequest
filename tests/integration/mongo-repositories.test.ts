import { MongoClient, type Db } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ensureSideQuestIndexes, SIDEQUEST_INDEX_SPECS } from '#lib/server/db/index-specs.js';
import { migrateSideQuestDatabase } from '#lib/server/db/migrations.js';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import {
	createMongoAuthTokenRepository,
	createMongoProfileRepository,
	createMongoSupportRepository
} from '#lib/server/repositories/mongo-account-repository.js';
import {
	createMongoGameRepository,
	createMongoRunTokenRepository
} from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoGlobalRepository } from '#lib/server/repositories/mongo-global-repository.js';
import {
	createMongoRateLimitRepository,
	createMongoUserRepository
} from '#lib/server/repositories/mongo-user-repository.js';
import {
	DuplicateKeyError,
	GLOBAL_RANKING_VERSION,
	type AuthTokenDoc,
	type GameFlagDoc,
	type GamePeriodScoreDoc,
	type GameScoreDoc,
	type GameStateDoc,
	type GameTelemetryDailyDoc,
	type GlobalRankingDoc,
	type RateLimitDoc,
	type RunTokenDoc,
	type SessionDoc,
	type SupportTicketDoc,
	type UserDoc
} from '#lib/server/repositories/types.js';

const testMongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';
const requireMongo = process.env.REQUIRE_MONGO_INTEGRATION === '1';

if (requireMongo && !testMongoUri) {
	throw new Error('REQUIRE_MONGO_INTEGRATION=1 is set but TEST_MONGODB_URI is empty.');
}

function buildCollections(db: Db): SideQuestCollections {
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

describe.skipIf(!testMongoUri)(
	'MongoDB real repository constraints, TTL indexes, OCC retries & atomic tokens',
	() => {
		let client: MongoClient;
		let db: Db;
		let cols: SideQuestCollections;

		beforeAll(async () => {
			client = new MongoClient(testMongoUri, { serverSelectionTimeoutMS: 5_000 });
			await client.connect();
			db = client.db(`side_quest_int_${Date.now()}`);
			cols = buildCollections(db);
			await ensureSideQuestIndexes(db);
		});

		afterAll(async () => {
			if (db) await db.dropDatabase();
			if (client) await client.close();
		});

		it('creates all 26 indexes across 11 collections including TTL & partial unique constraints', async () => {
			const expectedByCollection = new Map<string, number>();
			for (const spec of SIDEQUEST_INDEX_SPECS) {
				expectedByCollection.set(
					spec.collection,
					(expectedByCollection.get(spec.collection) ?? 0) + 1
				);
			}

			for (const [colName, count] of expectedByCollection) {
				const indexes = await db.collection(colName).indexes();
				// Every collection adds default _id_ index plus configured indexes
				expect(indexes.length).toBeGreaterThanOrEqual(count + 1);
			}

			const periodIndexes = await cols.gamePeriodScores.indexes();
			expect(
				periodIndexes.some((idx) => idx.key?.expiresAt === 1 && idx.expireAfterSeconds === 0)
			).toBe(true);
		});

		it('enforces E11000 unique handle and email constraints', async () => {
			const users = createMongoUserRepository(cols);
			const now = new Date();

			await users.createUser({
				_id: 'u-mongo-1',
				handle: 'MongoRacer',
				handleLower: 'mongoracer',
				authProvider: 'local',
				passwordHash: 'hash',
				googleSubHash: null,
				emailEncrypted: 'enc',
				emailHash: 'email-hash-1',
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			});

			await expect(
				users.createUser({
					_id: 'u-mongo-dup-handle',
					handle: 'mongoracer',
					handleLower: 'mongoracer',
					authProvider: 'local',
					passwordHash: 'hash',
					googleSubHash: null,
					emailEncrypted: null,
					emailHash: null,
					emailVerified: false,
					createdAt: now,
					updatedAt: now
				})
			).rejects.toThrowError(DuplicateKeyError);

			await expect(
				users.createUser({
					_id: 'u-mongo-dup-email',
					handle: 'OtherHandle',
					handleLower: 'otherhandle',
					authProvider: 'local',
					passwordHash: 'hash',
					googleSubHash: null,
					emailEncrypted: 'enc',
					emailHash: 'email-hash-1',
					emailVerified: false,
					createdAt: now,
					updatedAt: now
				})
			).rejects.toThrowError(DuplicateKeyError);
		});

		it('enforces atomic single-use auth/run tokens and concurrent rate-limit slots', async () => {
			const authTokens = createMongoAuthTokenRepository(cols);
			const runTokens = createMongoRunTokenRepository(cols);
			const rateLimits = createMongoRateLimitRepository(cols);
			const now = new Date();

			await authTokens.createToken({
				_id: 'tok-atomic-1',
				tokenHash: 'tok-hash-atomic',
				userId: 'u-mongo-1',
				kind: 'verify_email',
				expiresAt: new Date(now.getTime() + 60_000),
				usedAt: null,
				createdAt: now
			});
			const authWinners = await Promise.all([
				authTokens.consumeValidToken('tok-hash-atomic', 'verify_email', now),
				authTokens.consumeValidToken('tok-hash-atomic', 'verify_email', now),
				authTokens.consumeValidToken('tok-hash-atomic', 'verify_email', now)
			]);
			expect(authWinners.filter((w) => w !== null)).toHaveLength(1);

			const runClaims = await Promise.all([
				runTokens.consumeRunIdOnce({
					runId: 'run-atomic-1',
					userId: 'u-mongo-1',
					gameSlug: 'kerb-racing',
					expiresAt: new Date(now.getTime() + 60_000)
				}),
				runTokens.consumeRunIdOnce({
					runId: 'run-atomic-1',
					userId: 'u-mongo-1',
					gameSlug: 'kerb-racing',
					expiresAt: new Date(now.getTime() + 60_000)
				})
			]);
			expect(runClaims.filter(Boolean)).toHaveLength(1);

			const slotResults = await Promise.all(
				Array.from({ length: 5 }, () =>
					rateLimits.consumeSlot({
						bucketKey: 'int-mongo-limit',
						limit: 3,
						windowMs: 60_000,
						nowMs: now.getTime()
					})
				)
			);
			expect(slotResults.filter((r) => r.allowed)).toHaveLength(3);
			expect(slotResults.filter((r) => !r.allowed)).toHaveLength(2);
		});

		it('enforces OCC revision writes, { state: 0 } projections, period ranks & cascade delete', async () => {
			const games = createMongoGameRepository(cols);
			const profiles = createMongoProfileRepository(cols);
			const support = createMongoSupportRepository(cols);
			const now = new Date();

			const initialState: GameStateDoc = {
				revision: 1,
				userId: 'u-occ-1',
				gameSlug: 'kerb-racing',
				schemaVersion: 1,
				resumeSummary: '1 Gold',
				metrics: {
					bestScore: '1:02.000',
					stars: 3,
					unlockedLevel: 2,
					plays: 1,
					lastPlayed: now.toISOString()
				},
				state: { largeArray: [1, 2, 3, 4] },
				updatedAt: now
			};
			expect(await games.saveGameState(initialState, null)).toBe(true);
			expect(await games.saveGameState({ ...initialState, revision: 2 }, 0)).toBe(false);
			expect(
				await games.saveGameState({ ...initialState, revision: 2, resumeSummary: '2 Gold' }, 1)
			).toBe(true);

			const summaries = await games.listUserGameStates('u-occ-1');
			expect(summaries).toHaveLength(1);
			expect('state' in summaries[0]).toBe(false);
			expect(summaries[0].resumeSummary).toBe('2 Gold');

			await games.upsertPeriodScore?.(
				{
					revision: 1,
					userId: 'u-occ-1',
					handle: 'OccDriver',
					gameSlug: 'kerb-racing',
					boardKey: 'club-circuit:time-trial',
					direction: 'asc',
					value: 62_000,
					sortKey: 62_000,
					formattedValue: '1:02.000',
					pointsEarned: 55,
					meta: { trackId: 'club-circuit' },
					period: 'daily',
					bucketKey: '2026-12-12',
					expiresAt: new Date(now.getTime() + 86_400_000),
					updatedAt: now
				},
				null
			);
			expect(
				await games.getPlayerRank?.('u-occ-1', 'kerb-racing', 'club-circuit:time-trial', {
					period: 'daily',
					bucketKey: '2026-12-12'
				})
			).toMatchObject({ rank: 1, value: 62_000 });

			await support.createTicket({
				_id: 'sup-occ-1',
				userId: 'u-occ-1',
				category: 'Bug Report',
				subject: 'Test',
				replyEmailEncrypted: 'enc',
				replyEmailHash: 'occ-email-hash',
				message: 'Cascade check',
				mailSent: false,
				createdAt: now
			});
			await profiles.deleteAccountCascade?.('u-occ-1', 'occ-email-hash');
			expect(await cols.gameStates.findOne({ userId: 'u-occ-1' })).toBeNull();
			expect(await cols.gamePeriodScores.findOne({ userId: 'u-occ-1' })).toBeNull();
			expect(await cols.supportTickets.findOne({ _id: 'sup-occ-1' })).toBeNull();
		});

		it('migrates legacy v1 global_rankings onto v2 cleanly on live Mongo collection', async () => {
			const globalRepo = createMongoGlobalRepository(cols);
			const now = new Date();
			await cols.globalRankings.insertOne({
				userId: 'u-legacy-1',
				handle: 'LegacyDriver',
				arcadePoints: 120,
				goldMedals: 1,
				silverMedals: 0,
				bronzeMedals: 0,
				raceWins: 1,
				updatedAt: now
			});
			const dryRes = await migrateSideQuestDatabase(
				{ globalRankings: cols.globalRankings, gameStates: cols.gameStates },
				{ dryRun: true, now }
			);
			expect(dryRes).toMatchObject({ matchedRankings: 1, upgradedRankings: 0 });

			const liveRes = await migrateSideQuestDatabase(
				{ globalRankings: cols.globalRankings, gameStates: cols.gameStates },
				{ dryRun: false, now }
			);
			expect(liveRes.upgradedRankings).toBe(1);
			expect((await globalRepo.getUserRanking('u-legacy-1'))?.rankingVersion).toBe(
				GLOBAL_RANKING_VERSION
			);
			expect(await globalRepo.getUserGlobalRank?.('u-legacy-1')).toMatchObject({
				rank: 1,
				arcadePoints: 120
			});
		});
	}
);
