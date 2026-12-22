import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import { ACTIVE_ACCOUNT } from '#lib/server/repositories/mongo-account-write.js';
import type { AccountDeletionRepository, UserDoc } from '#lib/server/repositories/types.js';

const RETRY_DELAY_MS = 5 * 60_000;
const RETRY_BATCH_SIZE = 10;
const DELETE_OPTIONS = { timeoutMS: 5_000 } as const;

async function deleteDependentRecords(cols: SideQuestCollections, user: UserDoc): Promise<boolean> {
	const userId = user._id;
	const ticketFilter = user.emailHash
		? { $or: [{ userId }, { replyEmailHash: user.emailHash }] }
		: { userId };
	const writes = await Promise.allSettled([
		cols.sessions.deleteMany({ userId }, DELETE_OPTIONS),
		cols.authTokens.deleteMany({ userId }, DELETE_OPTIONS),
		cols.supportTickets.deleteMany(ticketFilter, DELETE_OPTIONS),
		cols.globalRankings.deleteMany({ userId }, DELETE_OPTIONS),
		cols.gameStates.deleteMany({ userId }, DELETE_OPTIONS),
		cols.gameScores.deleteMany({ userId }, DELETE_OPTIONS),
		cols.gamePeriodScores.deleteMany({ userId }, DELETE_OPTIONS),
		cols.scoreReceipts.deleteMany({ userId }, DELETE_OPTIONS),
		cols.progressWrites.deleteMany({ userId }, DELETE_OPTIONS),
		cols.runTokens.deleteMany({ userId }, DELETE_OPTIONS)
	]);
	return writes.every((write) => write.status === 'fulfilled');
}

export function createMongoAccountDeletionRepository(
	cols: SideQuestCollections
): AccountDeletionRepository {
	async function attempt(userId: string, now: Date): Promise<boolean> {
		try {
			const claimed = await cols.users.findOneAndUpdate(
				{ _id: userId, deletionRetryAt: { $lte: now } },
				{ $set: { deletionRetryAt: new Date(now.getTime() + RETRY_DELAY_MS) } },
				{ ...DELETE_OPTIONS, returnDocument: 'after' }
			);
			if (!claimed) return false;
			if (!(await deleteDependentRecords(cols, claimed))) return false;
			const result = await cols.users.deleteOne(
				{ _id: userId, deletionRetryAt: claimed.deletionRetryAt },
				DELETE_OPTIONS
			);
			return result.deletedCount === 1;
		} catch {
			return false;
		}
	}

	return {
		async request(userId) {
			const now = new Date();
			await cols.users.updateOne(
				{ _id: userId, ...ACTIVE_ACCOUNT },
				{ $set: { deletionRequestedAt: now, deletionRetryAt: now } },
				{ ...DELETE_OPTIONS, writeConcern: { w: 'majority' } }
			);
			return attempt(userId, now);
		},
		async finishPending() {
			const now = new Date();
			const queued = await cols.users
				.find<Pick<UserDoc, '_id'>>(
					{ deletionRetryAt: { $type: 'date', $lte: now } },
					{ ...DELETE_OPTIONS, projection: { _id: 1 } }
				)
				.sort({ deletionRetryAt: 1, _id: 1 })
				.limit(RETRY_BATCH_SIZE)
				.toArray();
			const outcomes = await Promise.allSettled(queued.map((user) => attempt(user._id, now)));
			const deleted = outcomes.filter(
				(outcome) => outcome.status === 'fulfilled' && outcome.value
			).length;
			return { deleted, pending: queued.length - deleted };
		}
	};
}
