import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import type { SessionDoc, UserDoc, UserRepository } from '#lib/server/repositories/types.js';

export function createMongoUserRepository(cols: SideQuestCollections): UserRepository {
	return {
		findById: (id) => cols.users.findOne({ _id: id }),
		findByHandleLower: (handleLower) => cols.users.findOne({ handleLower }),
		findByGoogleSubHash: (googleSubHash) => cols.users.findOne({ googleSubHash }),
		findByEmailHash: (emailHash) => cols.users.findOne({ emailHash }),
		createUser: async (user: UserDoc) => {
			await cols.users.insertOne(user);
		},
		linkGoogleAccount: async (userId, googleSubHash, emailEncrypted, emailHash) => {
			await cols.users.updateOne(
				{ _id: userId },
				{
					$set: {
						googleSubHash,
						emailEncrypted,
						emailHash,
						updatedAt: new Date()
					}
				}
			);
		},
		createSession: async (session: SessionDoc) => {
			await cols.sessions.insertOne(session);
		},
		findValidSessionByTokenHash: (tokenHash, now) =>
			cols.sessions.findOne({ tokenHash, expiresAt: { $gt: now } }),
		deleteSessionByTokenHash: async (tokenHash) => {
			await cols.sessions.deleteOne({ tokenHash });
		},
		deleteSessionsForUser: async (userId) => {
			await cols.sessions.deleteMany({ userId });
		}
	};
}
