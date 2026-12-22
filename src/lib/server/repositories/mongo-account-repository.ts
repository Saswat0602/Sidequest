import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import { createMongoAccountDeletionRepository } from '#lib/server/repositories/mongo-account-deletion-repository.js';
import {
	ACTIVE_ACCOUNT,
	writeForActiveAccount
} from '#lib/server/repositories/mongo-account-write.js';
import type {
	AccountDeletionRepository,
	AccountProfileRepository,
	AccountRawExportSnapshot,
	AuthTokenDoc,
	AuthTokenKind,
	AuthTokenRepository,
	ProfileUpdatePatch,
	SupportTicketDoc,
	SupportTicketRepository,
	UserDoc
} from '#lib/server/repositories/types.js';

export function createMongoProfileRepository(
	cols: SideQuestCollections,
	deletions: AccountDeletionRepository = createMongoAccountDeletionRepository(cols)
): AccountProfileRepository {
	return {
		updateProfile: async (userId: string, patch: ProfileUpdatePatch): Promise<UserDoc | null> => {
			const res = await cols.users.findOneAndUpdate(
				{ _id: userId, ...ACTIVE_ACCOUNT },
				{ $set: { ...patch, updatedAt: new Date() } },
				{ returnDocument: 'after' }
			);
			return res ?? null;
		},
		updatePasswordHash: async (userId: string, passwordHash: string): Promise<void> => {
			await cols.users.updateOne(
				{ _id: userId, ...ACTIVE_ACCOUNT },
				{ $set: { passwordHash, updatedAt: new Date() } }
			);
		},
		cascadeHandleUpdate: async (userId: string, handle: string): Promise<void> => {
			await Promise.all([
				cols.globalRankings.updateMany({ userId }, { $set: { handle, updatedAt: new Date() } }),
				cols.gameScores.updateMany({ userId }, { $set: { handle, updatedAt: new Date() } }),
				cols.gamePeriodScores.updateMany({ userId }, { $set: { handle, updatedAt: new Date() } })
			]);
		},
		exportAccountData: async (userId: string): Promise<AccountRawExportSnapshot | null> => {
			const user = await cols.users.findOne({ _id: userId, ...ACTIVE_ACCOUNT });
			if (!user) return null;
			const ticketFilter = user.emailHash
				? { $or: [{ userId }, { replyEmailHash: user.emailHash }] }
				: { userId };
			const [globalRanking, gameStates, gameScores, scoreReceipts, progressWrites, supportTickets] =
				await Promise.all([
					cols.globalRankings.findOne({ userId }),
					cols.gameStates.find({ userId }).toArray(),
					cols.gameScores.find({ userId }).toArray(),
					cols.scoreReceipts.find({ userId }).sort({ gameSlug: 1, submissionId: 1 }).toArray(),
					cols.progressWrites.find({ userId }).sort({ gameSlug: 1, streamId: 1 }).toArray(),
					cols.supportTickets.find(ticketFilter).sort({ createdAt: -1 }).limit(100).toArray()
				]);
			return {
				user,
				globalRanking,
				gameStates,
				gameScores,
				scoreReceipts,
				progressWrites,
				supportTickets
			};
		},
		deleteAccountCascade: (userId) => deletions.request(userId)
	};
}

export function createMongoAuthTokenRepository(cols: SideQuestCollections): AuthTokenRepository {
	return {
		createToken: async (doc: AuthTokenDoc): Promise<void> => {
			await writeForActiveAccount(cols, doc.userId, (session) =>
				cols.authTokens.insertOne(doc, { session })
			);
		},
		invalidateUserTokens: async (userId: string, kind: AuthTokenKind, now: Date): Promise<void> => {
			await cols.authTokens.updateMany({ userId, kind, usedAt: null }, { $set: { usedAt: now } });
		},
		consumeValidToken: async (
			tokenHash: string,
			kind: AuthTokenKind,
			now: Date
		): Promise<AuthTokenDoc | null> => {
			const doc = await cols.authTokens.findOneAndUpdate(
				{ tokenHash, kind, usedAt: null, expiresAt: { $gt: now } },
				{ $set: { usedAt: now } },
				{ returnDocument: 'before' }
			);
			return doc ?? null;
		}
	};
}

export function createMongoSupportRepository(cols: SideQuestCollections): SupportTicketRepository {
	return {
		createTicket: async (doc: SupportTicketDoc): Promise<void> => {
			if (doc.userId) {
				await writeForActiveAccount(cols, doc.userId, (session) =>
					cols.supportTickets.insertOne(doc, { session })
				);
				return;
			}
			await cols.supportTickets.insertOne(doc);
		},
		markTicketMailSent: async (id: string, sent: boolean): Promise<void> => {
			await cols.supportTickets.updateOne({ _id: id }, { $set: { mailSent: sent } });
		}
	};
}
