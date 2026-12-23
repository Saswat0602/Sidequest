import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { streamUserAccountData } from '#lib/server/services/account-export.js';
import { encryptSensitiveText } from '#lib/server/auth/crypto.js';
import {
	queryGlobalLeaderboard,
	queryUnifiedGameLeaderboard
} from '#lib/server/services/leaderboard-query-service.js';
import { MongoClient, type Db } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ensureSideQuestIndexes, SIDEQUEST_INDEX_SPECS } from '#lib/server/db/index-specs.js';
import { migrateSideQuestDatabase } from '#lib/server/db/migrations.js';
import {
	bindMongoCollections,
	type SideQuestCollections
} from '#lib/server/db/mongo-collections.js';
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
	type GameStateDoc,
	type ScoreTransactionRepository
} from '#lib/server/repositories/types.js';
import { getLeaderboardBucketKey } from '#lib/server/services/game-sync-validation.js';
import { submitScoreTransaction } from '#lib/server/services/score-submission-service.js';
import { scoreAttempt, seedAccount } from './mongo-score-fixture.js';

const testMongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';
const requireMongo = process.env.REQUIRE_MONGO_INTEGRATION === '1';

if (requireMongo && !testMongoUri) {
	throw new Error('REQUIRE_MONGO_INTEGRATION=1 is set but TEST_MONGODB_URI is empty.');
}

const scoreWrites = [
	'run token',
	'all-time',
	'daily',
	'weekly',
	'progress',
	'ranking',
	'receipt'
] as const;
type ScoreWrite = (typeof scoreWrites)[number];

function failAfterScoreWrite(
	transactions: ScoreTransactionRepository,
	failure: ScoreWrite
): ScoreTransactionRepository {
	const check = (write: ScoreWrite): void => {
		if (write === failure) throw new Error(`Interrupted after ${write} write`);
	};
	return {
		...transactions,
		transact: (write) =>
			transactions.transact((scope) => {
				const upsertPeriod = scope.games.upsertPeriodScore;
				if (!upsertPeriod) throw new Error('Missing period repository');
				return write({
					...scope,
					games: {
						...scope.games,
						async upsertGameScore(...args) {
							const result = await scope.games.upsertGameScore(...args);
							check('all-time');
							return result;
						},
						async upsertPeriodScore(doc, revision) {
							const result = await upsertPeriod(doc, revision);
							check(doc.period);
							return result;
						},
						async saveGameState(...args) {
							const result = await scope.games.saveGameState(...args);
							check('progress');
							return result;
						}
					},
					rankings: {
						...scope.rankings,
						async upsertRanking(...args) {
							const result = await scope.rankings.upsertRanking(...args);
							check('ranking');
							return result;
						}
					},
					runTokens: {
						...scope.runTokens,
						async consumeRunIdOnce(input) {
							const result = await scope.runTokens.consumeRunIdOnce(input);
							check('run token');
							return result;
						}
					},
					async insertReceipt(receipt) {
						await scope.insertReceipt(receipt);
						check('receipt');
					}
				});
			})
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
			cols = bindMongoCollections(db);
			await ensureSideQuestIndexes(db);
		});

		afterAll(async () => {
			if (db) await db.dropDatabase();
			if (client) await client.close();
		});

		it('creates all declared indexes including TTL and partial unique constraints', async () => {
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

			await seedAccount(cols, 'u-occ-1');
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
			await profiles.cascadeHandleUpdate('u-occ-1', 'Updated');
			expect(await cols.gamePeriodScores.findOne({ userId: 'u-occ-1' })).toMatchObject({
				handle: 'Updated',
				updatedAt: now
			});
			const plan = await cols.gamePeriodScores
				.find({ userId: 'u-occ-1' })
				.explain('executionStats');
			const planner: unknown = plan.queryPlanner;
			expect(planner).toMatchObject({ winningPlan: { inputStage: { indexName: 'userId_1' } } });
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

		it.each(scoreWrites)(
			'rolls back every score write after an interruption at %s',
			async (stage) => {
				const input = await scoreAttempt(cols, stage, Date.now());
				const filter = { userId: input.user.id };
				const interrupted = failAfterScoreWrite(input.transactions, stage);
				await expect(
					submitScoreTransaction({ ...input, transactions: interrupted })
				).rejects.toThrow(`Interrupted after ${stage} write`);

				const collections = [
					cols.runTokens,
					cols.gameScores,
					cols.gamePeriodScores,
					cols.gameStates,
					cols.globalRankings,
					cols.scoreReceipts
				];
				for (const collection of collections)
					expect(await collection.countDocuments(filter)).toBe(0);

				await expect(submitScoreTransaction(input)).resolves.toMatchObject({
					ok: true,
					isNewBest: true
				});
				const counts = await Promise.all(
					collections.map((collection) => collection.countDocuments(filter))
				);
				expect(counts).toEqual([1, 1, 2, 1, 1, 1]);
				await expect(cols.globalRankings.findOne(filter)).resolves.toMatchObject({ raceWins: 1 });
			}
		);

		it('recovers a lost acknowledgement and concurrent retries in the original UTC buckets', async () => {
			const today = new Date();
			const nextMonday = Date.UTC(
				today.getUTCFullYear(),
				today.getUTCMonth(),
				today.getUTCDate() + ((8 - today.getUTCDay()) % 7) + 7
			);
			const acceptedAt = new Date(nextMonday - 1_000);
			const input = await scoreAttempt(cols, 'lost-ack', acceptedAt.getTime());
			const responses = await Promise.all([
				submitScoreTransaction(input),
				submitScoreTransaction(input)
			]);
			expect(responses).toMatchObject([
				{ ok: true, isNewBest: true },
				{ ok: true, isNewBest: true }
			]);

			const retry = { ...input, antiCheat: { ...input.antiCheat, nowMs: nextMonday + 86_400_000 } };
			await expect(submitScoreTransaction(retry)).resolves.toMatchObject({
				ok: true,
				isNewBest: true
			});
			await seedAccount(cols, 'other-account');
			await expect(
				submitScoreTransaction({ ...retry, user: { ...retry.user, id: 'other-account' } })
			).resolves.toMatchObject({ ok: false, status: 400 });
			const userId = input.user.id;
			const dailyBucketKey = getLeaderboardBucketKey('daily', acceptedAt);
			const weeklyBucketKey = getLeaderboardBucketKey('weekly', acceptedAt);
			const periods = await cols.gamePeriodScores.find({ userId }).sort({ period: 1 }).toArray();
			expect(periods).toMatchObject([
				{ period: 'daily', bucketKey: dailyBucketKey, revision: 1 },
				{ period: 'weekly', bucketKey: weeklyBucketKey, revision: 1 }
			]);
			expect(await cols.scoreReceipts.find({ userId }).toArray()).toMatchObject([
				{ acceptedAt, dailyBucketKey, weeklyBucketKey, isNewBest: true }
			]);
			expect(await cols.gameScores.findOne({ userId })).toMatchObject({ revision: 1 });
			expect(await cols.globalRankings.findOne({ userId })).toMatchObject({
				revision: 1,
				raceWins: 1
			});
		});

		it('rolls back the claim and all-time row when period revision retries are exhausted', async () => {
			const input = await scoreAttempt(cols, 'period-conflict', Date.now());
			const transactions: ScoreTransactionRepository = {
				...input.transactions,
				transact: (write) =>
					input.transactions.transact((scope) =>
						write({
							...scope,
							games: { ...scope.games, upsertPeriodScore: () => Promise.resolve(false) }
						})
					)
			};
			await expect(submitScoreTransaction({ ...input, transactions })).resolves.toMatchObject({
				ok: false,
				status: 409
			});
			const userId = input.user.id;
			expect(await cols.runTokens.findOne({ userId })).toBeNull();
			expect(await cols.gameScores.findOne({ userId })).toBeNull();
			await expect(submitScoreTransaction(input)).resolves.toMatchObject({
				ok: true,
				isNewBest: true
			});
		});
		it('paginates exact ties and keeps personalized ranks consistent on game and global boards', async () => {
			const gamesRepo = createMongoGameRepository(cols);
			const globalRepo = createMongoGlobalRepository(cols);
			const gameSlug = 'tie-test',
				boardKey = 'arena';
			const updatedAt = new Date();
			for (const userId of ['tie-c', 'tie-a', 'tie-b']) {
				const player = { userId, handle: userId, updatedAt };
				await cols.gameScores.insertOne({
					...player,
					gameSlug,
					boardKey,
					direction: 'desc',
					value: 20,
					sortKey: -20,
					formattedValue: '20',
					pointsEarned: 0,
					meta: {}
				});
				await cols.globalRankings.insertOne({
					...player,
					rankingVersion: GLOBAL_RANKING_VERSION,
					arcadePoints: 100000000,
					raceWins: 1,
					goldMedals: 0,
					silverMedals: 0,
					bronzeMedals: 0
				});
			}
			const counts = vi.spyOn(cols.gameScores, 'countDocuments');
			const options = { limit: 2, playerUserId: 'tie-c' };
			const game = (cursor: string | null) =>
				queryUnifiedGameLeaderboard({
					...options,
					gamesRepo,
					gameSlug,
					boardKey,
					period: 'all-time',
					cursor
				});
			const global = (cursor: string | null) =>
				queryGlobalLeaderboard({ ...options, globalRepo, cursor });
			for (const page of [game, global]) {
				const first = await page(null);
				expect(first.entries.map((row) => row.userId)).toEqual(['tie-a', 'tie-b']);
				expect(first.playerRank?.rank).toBe(3);
				const second = await page(first.nextCursor);
				expect(second.entries[0]).toMatchObject({ rank: 3, userId: 'tie-c' });
				expect(second.playerRank?.rank).toBe(3);
			}
			expect(counts).toHaveBeenCalledTimes(1);
			await cols.gameScores.updateOne(
				{ userId: 'tie-c' },
				{ $set: { value: 21, sortKey: -21, formattedValue: '21' } }
			);
			expect((await game(null)).playerRank?.rank).toBe(1);
			expect(counts).toHaveBeenCalledTimes(2);
			counts.mockRestore();
		});
		it('streams every support batch using only the public archive fields', async () => {
			const userId = 'export-pages';
			await seedAccount(cols, userId);
			const encryptionKey = 'integration-encryption-key-0123456789abcd';
			const replyEmailEncrypted = encryptSensitiveText('export@example.com', encryptionKey);
			await cols.supportTickets.insertMany(
				Array.from({ length: 129 }, (_, i) => ({
					_id: 'page-' + i,
					userId,
					category: 'Bug Report',
					subject: 'Test',
					replyEmailEncrypted,
					replyEmailHash: 'export-hash',
					message: 'test',
					mailSent: false,
					createdAt: new Date(Date.now() + i)
				}))
			);
			const stream = await streamUserAccountData({
				profileRepo: createMongoProfileRepository(cols),
				config: { encryptionKey },
				userId
			});
			const archive = await new Response(stream).text();
			expect(archive).not.toContain('replyEmailEncrypted');
			expect(archive).not.toContain('passwordHash');
			const parsed: unknown = JSON.parse(archive);
			expect(parsed).toHaveProperty('supportTickets.128.id', 'page-0');
			expect(parsed).toHaveProperty('supportTickets.128.replyEmail', 'export@example.com');
			expect(archive.match(/"id":"page-/g)).toHaveLength(129);
		});
		it('runs the shipped migration on legacy rankings and saves after interruption', async () => {
			const isolated = client.db('side_quest_cli_' + Date.now());
			const targets = bindMongoCollections(isolated);
			const cli = async (...args: string[]) => {
				const { stdout } = await promisify(execFile)('npm', ['run', 'db:migrate', '--', ...args], {
					env: { ...process.env, MONGODB_URI: testMongoUri, MONGODB_DB_NAME: isolated.databaseName }
				});
				return stdout;
			};
			try {
				const userId = 'legacy-cli';
				const updatedAt = new Date();
				await targets.globalRankings.insertOne({
					userId,
					handle: userId,
					arcadePoints: 55,
					goldMedals: 0,
					silverMedals: 0,
					bronzeMedals: 0,
					raceWins: 0,
					updatedAt
				});
				await targets.gameStates.insertMany(
					Array.from({ length: 65 }, (_, index) => ({
						userId: userId + index,
						gameSlug: 'ping-pong',
						state: { bestRally: 9, soloWins: 1 },
						resumeSummary: 'legacy',
						schemaVersion: 1,
						updatedAt
					}))
				);
				const dry = await cli('--dry-run');
				expect(dry).toContain('"matchedGameStates":65');
				expect(dry).toContain('"matchedRankings":1');
				expect(
					await targets.globalRankings.countDocuments({ rankingVersion: { $exists: true } })
				).toBe(0);
				expect(await targets.gameStates.countDocuments({ metrics: { $exists: true } })).toBe(0);

				const interrupted = vi
					.spyOn(targets.gameStates, 'updateOne')
					.mockRejectedValueOnce(new Error('interrupted'));
				await expect(migrateSideQuestDatabase(targets)).rejects.toThrow('interrupted');
				interrupted.mockRestore();
				expect(await targets.globalRankings.countDocuments({ rankingVersion: 2 })).toBe(1);
				await targets.globalRankings.insertOne({
					userId: 'next',
					handle: 'next',
					arcadePoints: 10,
					goldMedals: 0,
					silverMedals: 0,
					bronzeMedals: 0,
					raceWins: 0,
					updatedAt
				});
				const resumed = await cli();
				expect(resumed).toContain('"upgradedRankings":1');
				expect(resumed).toContain('"backfilledMetrics":65');
				expect(await targets.gameStates.countDocuments({ 'metrics.bestScore': '9 rally' })).toBe(
					65
				);
				const again = await cli();
				expect(again).toContain('"matchedRankings":0');
				expect(again).toContain('"matchedGameStates":0');
			} finally {
				await isolated.dropDatabase();
			}
		});
	}
);
