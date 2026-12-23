import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import {
	ACTIVE_ACCOUNT,
	writeForActiveAccount
} from '#lib/server/repositories/mongo-account-write.js';
import {
	isMongoDuplicateKeyError,
	resolveDuplicateKeyField
} from '#lib/server/repositories/mongo-revision-write.js';
import {
	DuplicateKeyError,
	type RateLimitRepository,
	type SessionDoc,
	type UserDoc,
	type UserRepository
} from '#lib/server/repositories/types.js';

export function createMongoUserRepository(cols: SideQuestCollections): UserRepository {
	return {
		findById: (id) => cols.users.findOne({ _id: id, ...ACTIVE_ACCOUNT }, { timeoutMS: 1000 }),
		findByHandleLower: (handleLower) => cols.users.findOne({ handleLower, ...ACTIVE_ACCOUNT }),
		findByGoogleSubHash: (googleSubHash) =>
			cols.users.findOne({ googleSubHash, ...ACTIVE_ACCOUNT }),
		findByEmailHash: (emailHash) => cols.users.findOne({ emailHash, ...ACTIVE_ACCOUNT }),
		createUser: async (user: UserDoc) => {
			try {
				await cols.users.insertOne(user);
			} catch (err: unknown) {
				const dup = resolveDuplicateKeyField(err);
				if (dup) throw new DuplicateKeyError(dup);
				throw err;
			}
		},
		linkGoogleAccount: async (userId, googleSubHash, emailEncrypted, emailHash) => {
			try {
				await cols.users.updateOne(
					{ _id: userId, emailVerified: true, ...ACTIVE_ACCOUNT },
					{
						$set: {
							googleSubHash,
							emailEncrypted,
							emailHash,
							updatedAt: new Date()
						}
					}
				);
			} catch (err: unknown) {
				const dup = resolveDuplicateKeyField(err);
				if (dup) throw new DuplicateKeyError(dup);
				throw err;
			}
		},
		createSession: async (session: SessionDoc) => {
			await writeForActiveAccount(cols, session.userId, (transaction) =>
				cols.sessions.insertOne(session, { session: transaction })
			);
		},
		findValidSessionByTokenHash: (tokenHash, now) =>
			cols.sessions.findOne({ tokenHash, expiresAt: { $gt: now } }, { timeoutMS: 1000 }),
		deleteSessionByTokenHash: async (tokenHash) => {
			await cols.sessions.deleteOne({ tokenHash });
		},
		deleteSessionsForUser: async (userId) => {
			await cols.sessions.deleteMany({ userId });
		}
	};
}

export function createMongoRateLimitRepository(cols: SideQuestCollections): RateLimitRepository {
	return {
		consumeSlot: async ({ bucketKey, limit, windowMs, nowMs }) => {
			const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
			const windowKey = `${bucketKey}:${windowStartMs}`;
			const expiresAt = new Date(windowStartMs + windowMs + 60_000);
			const retryAfterSec = Math.max(1, Math.ceil((windowStartMs + windowMs - nowMs) / 1000));

			for (let attempt = 0; attempt < 2; attempt += 1) {
				try {
					const doc = await cols.rateLimits.findOneAndUpdate(
						{ _id: windowKey },
						{
							$inc: { count: 1 },
							$setOnInsert: { windowStartMs, expiresAt }
						},
						{ upsert: true, returnDocument: 'after' }
					);
					const count = doc?.count ?? 1;
					return {
						allowed: count <= limit,
						remaining: Math.max(0, limit - count),
						retryAfterSec
					};
				} catch (err: unknown) {
					if (attempt === 0 && isMongoDuplicateKeyError(err)) continue;
					throw err;
				}
			}

			return { allowed: false, remaining: 0, retryAfterSec };
		}
	};
}
