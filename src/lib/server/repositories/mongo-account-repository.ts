import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type {
	AccountProfileRepository,
	AuthTokenDoc,
	AuthTokenKind,
	AuthTokenRepository,
	ProfileUpdatePatch,
	SupportTicketDoc,
	SupportTicketRepository,
	UserDoc
} from '#lib/server/repositories/types.js';

export function createMongoProfileRepository(cols: SideQuestCollections): AccountProfileRepository {
	return {
		updateProfile: async (userId: string, patch: ProfileUpdatePatch): Promise<UserDoc | null> => {
			const res = await cols.users.findOneAndUpdate(
				{ _id: userId },
				{ $set: { ...patch, updatedAt: new Date() } },
				{ returnDocument: 'after' }
			);
			return res ?? null;
		},
		updatePasswordHash: async (userId: string, passwordHash: string): Promise<void> => {
			await cols.users.updateOne(
				{ _id: userId },
				{ $set: { passwordHash, updatedAt: new Date() } }
			);
		},
		cascadeHandleUpdate: async (userId: string, handle: string): Promise<void> => {
			await Promise.all([
				cols.globalRankings.updateMany({ userId }, { $set: { handle, updatedAt: new Date() } }),
				cols.gameScores.updateMany({ userId }, { $set: { handle, updatedAt: new Date() } })
			]);
		}
	};
}

export function createMongoAuthTokenRepository(cols: SideQuestCollections): AuthTokenRepository {
	return {
		createToken: async (doc: AuthTokenDoc): Promise<void> => {
			await cols.authTokens.insertOne(doc);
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
			await cols.supportTickets.insertOne(doc);
		},
		markTicketMailSent: async (id: string, sent: boolean): Promise<void> => {
			await cols.supportTickets.updateOne({ _id: id }, { $set: { mailSent: sent } });
		}
	};
}
