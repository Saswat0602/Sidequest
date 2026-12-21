import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import { fenceAccountWrite } from '#lib/server/repositories/mongo-account-write.js';
import {
	createMongoGameRepository,
	createMongoRunTokenRepository
} from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoGlobalRepository } from '#lib/server/repositories/mongo-global-repository.js';
import { isMongoDuplicateKeyError } from '#lib/server/repositories/mongo-revision-write.js';
import type {
	ScoreReceiptKey,
	ScoreTransactionRepository,
	ScoreTransactionScope
} from '#lib/server/repositories/types.js';

const MAX_DUPLICATE_KEY_RETRIES = 2;
const TRANSACTION_TIMEOUT_MS = 5_000;

function receiptFilter({ userId, gameSlug, submissionId }: ScoreReceiptKey): ScoreReceiptKey {
	return { userId, gameSlug, submissionId };
}

export function createMongoScoreTransactionRepository(
	cols: SideQuestCollections
): ScoreTransactionRepository {
	return {
		getReceipt: (key) => cols.scoreReceipts.findOne(receiptFilter(key)),
		async transact<T>(write: (scope: ScoreTransactionScope) => Promise<T>): Promise<T> {
			const deadline = Date.now() + TRANSACTION_TIMEOUT_MS;
			for (let attempt = 0; ; attempt += 1) {
				try {
					return await cols.db.client.withSession((session) =>
						session.withTransaction(
							() =>
								write({
									games: createMongoGameRepository(cols, session),
									rankings: createMongoGlobalRepository(cols, session),
									runTokens: createMongoRunTokenRepository(cols, session),
									fenceUser: (userId) => fenceAccountWrite(cols, userId, session),
									getReceipt: (key) => cols.scoreReceipts.findOne(receiptFilter(key), { session }),
									async insertReceipt(receipt) {
										await cols.scoreReceipts.insertOne(receipt, { session });
									}
								}),
							{
								timeoutMS: Math.max(1, deadline - Date.now()),
								readConcern: { level: 'snapshot' },
								writeConcern: { w: 'majority' }
							}
						)
					);
				} catch (error: unknown) {
					if (
						!isMongoDuplicateKeyError(error) ||
						attempt >= MAX_DUPLICATE_KEY_RETRIES ||
						Date.now() >= deadline
					) {
						throw error;
					}
				}
			}
		}
	};
}
