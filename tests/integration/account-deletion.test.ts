import { MongoClient, type Db } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ensureSideQuestIndexes } from '#lib/server/db/index-specs.js';
import {
	bindMongoCollections,
	type SideQuestCollections
} from '#lib/server/db/mongo-collections.js';
import { createMongoAccountDeletionRepository } from '#lib/server/repositories/mongo-account-deletion-repository.js';
import { writeForActiveAccount } from '#lib/server/repositories/mongo-account-write.js';
import { createMongoGameRepository } from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoUserRepository } from '#lib/server/repositories/mongo-user-repository.js';
import { InactiveAccountError } from '#lib/server/repositories/types.js';
import { syncUnifiedGameState } from '#lib/server/services/game-sync-service.js';
import { submitScoreTransaction } from '#lib/server/services/score-submission-service.js';
import { scoreAttempt } from './mongo-score-fixture.js';

const mongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';
const dependentCollections = [
	'sessions',
	'authTokens',
	'supportTickets',
	'globalRankings',
	'gameStates',
	'progressWrites',
	'gameScores',
	'gamePeriodScores',
	'scoreReceipts',
	'runTokens'
] as const;

async function seedDependentRecords(cols: SideQuestCollections, label: string) {
	const now = new Date();
	const input = await scoreAttempt(cols, label, now.getTime());
	const userId = input.user.id;
	const expiresAt = new Date(now.getTime() + 60_000);
	await expect(submitScoreTransaction(input)).resolves.toMatchObject({ ok: true });
	await Promise.all([
		cols.progressWrites.insertOne({
			userId,
			gameSlug: input.gameSlug,
			streamId: 'account-deletion-progress',
			sequence: 1,
			counters: { 'records.club-circuit': 1 }
		}),
		cols.sessions.insertOne({ _id: userId, userId, tokenHash: userId, createdAt: now, expiresAt }),
		cols.authTokens.insertOne({
			_id: userId,
			userId,
			tokenHash: userId,
			createdAt: now,
			expiresAt,
			kind: 'verify_email',
			usedAt: null
		}),
		cols.supportTickets.insertOne({
			_id: userId,
			userId,
			category: 'Bug Report',
			subject: 'Audit fixture',
			replyEmailEncrypted: 'fixture',
			replyEmailHash: userId,
			message: 'Deletion retry fixture',
			mailSent: false,
			createdAt: now
		})
	]);
	return input;
}

describe.skipIf(!mongoUri)('Recoverable account deletion on a MongoDB replica set', () => {
	let client: MongoClient;
	let db: Db;
	let cols: SideQuestCollections;

	beforeAll(async () => {
		client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5_000 });
		await client.connect();
		db = client.db(`side_quest_int_deletions_${Date.now()}`);
		cols = bindMongoCollections(db);
		await ensureSideQuestIndexes(db);
	});

	afterAll(async () => {
		if (db) await db.dropDatabase();
		if (client) await client.close();
	});

	it.each(dependentCollections)(
		'keeps the job and retries after a %s deletion fails',
		async (collection) => {
			const input = await seedDependentRecords(cols, `delete-${collection}`);
			const userId = input.user.id;
			const deletions = createMongoAccountDeletionRepository(cols);
			const failingDelete = vi
				.spyOn(cols[collection], 'deleteMany')
				.mockRejectedValueOnce(new Error('Injected deletion failure'));
			try {
				await expect(deletions.request(userId)).resolves.toBe(false);
			} finally {
				failingDelete.mockRestore();
			}
			const deleting = await cols.users.findOne({ _id: userId });
			expect(deleting?.deletionRequestedAt).toBeInstanceOf(Date);
			expect(await createMongoUserRepository(cols).findById(userId)).toBeNull();
			expect(await cols[collection].countDocuments({ userId })).toBeGreaterThan(0);
			await expect(
				writeForActiveAccount(cols, userId, (session) =>
					syncUnifiedGameState(
						createMongoGameRepository(cols, session),
						input.user,
						input.gameSlug,
						'{}'
					)
				)
			).rejects.toBeInstanceOf(InactiveAccountError);
			await expect(
				submitScoreTransaction({
					...input,
					submission: { ...input.submission, submissionId: 'different-attempt' }
				})
			).rejects.toBeInstanceOf(InactiveAccountError);

			await cols.users.updateOne({ _id: userId }, { $set: { deletionRetryAt: new Date(0) } });
			await expect(deletions.finishPending()).resolves.toEqual({ deleted: 1, pending: 0 });
			expect(await cols.users.findOne({ _id: userId })).toBeNull();
			for (const key of dependentCollections)
				expect(await cols[key].countDocuments({ userId })).toBe(0);
		}
	);

	it('retries if the final user deletion fails after its dependent records are removed', async () => {
		const input = await seedDependentRecords(cols, 'delete-user-row');
		const userId = input.user.id;
		const deletions = createMongoAccountDeletionRepository(cols);
		const failedUserDelete = vi
			.spyOn(cols.users, 'deleteOne')
			.mockRejectedValueOnce(new Error('Injected user deletion failure'));
		try {
			await expect(deletions.request(userId)).resolves.toBe(false);
		} finally {
			failedUserDelete.mockRestore();
		}
		for (const key of dependentCollections)
			expect(await cols[key].countDocuments({ userId })).toBe(0);
		expect(await cols.users.countDocuments({ _id: userId })).toBe(1);
		await cols.users.updateOne({ _id: userId }, { $set: { deletionRetryAt: new Date(0) } });
		await expect(deletions.finishPending()).resolves.toEqual({ deleted: 1, pending: 0 });
		expect(await cols.users.countDocuments({ _id: userId })).toBe(0);
	});

	it.each(['save', 'score'] as const)(
		'removes a %s that wins the commit race with account deletion',
		async (operation) => {
			const input = await scoreAttempt(cols, `in-flight-${operation}`, Date.now());
			const userId = input.user.id;
			const readyToCommit = Promise.withResolvers<void>();
			const resumeCommit = Promise.withResolvers<void>();
			const waitBeforeCommit = async (): Promise<void> => {
				readyToCommit.resolve();
				await resumeCommit.promise;
			};
			const inFlight =
				operation === 'save'
					? writeForActiveAccount(cols, userId, async (session) => {
							const result = await syncUnifiedGameState(
								createMongoGameRepository(cols, session),
								input.user,
								input.gameSlug,
								'{}'
							);
							await waitBeforeCommit();
							return result;
						})
					: submitScoreTransaction({
							...input,
							transactions: {
								...input.transactions,
								transact: (write) =>
									input.transactions.transact(async (scope) => {
										const result = await write(scope);
										await waitBeforeCommit();
										return result;
									})
							}
						});
			await Promise.race([readyToCommit.promise, inFlight]);
			const deletion = createMongoAccountDeletionRepository(cols).request(userId);
			resumeCommit.resolve();
			await expect(inFlight).resolves.toMatchObject({ ok: true });
			await expect(deletion).resolves.toBe(true);
			for (const collection of dependentCollections)
				expect(await cols[collection].countDocuments({ userId })).toBe(0);
		}
	);
});
