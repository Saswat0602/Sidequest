import {
	DuplicateKeyError,
	type AccountProfileRepository,
	type AuthTokenDoc,
	type AuthTokenRepository,
	type GamePeriodScoreDoc,
	type GameProgressWrite,
	type GameScoreDoc,
	type GameStateDoc,
	type GlobalRankingDoc,
	type RateLimitRepository,
	type RunTokenDoc,
	type ScoreReceiptDoc,
	type SessionDoc,
	type SupportTicketDoc,
	type SupportTicketRepository,
	type UserDoc,
	type UserRepository
} from '#lib/server/repositories/types.js';

export interface AuthReposState {
	readonly usersMap: Map<string, UserDoc>;
	readonly sessionsMap: Map<string, SessionDoc>;
	readonly authTokensMap: Map<string, AuthTokenDoc>;
	readonly supportTicketsMap: Map<string, SupportTicketDoc>;
	readonly globalRankingsMap: Map<string, GlobalRankingDoc>;
	readonly gameStatesMap: Map<string, GameStateDoc>;
	readonly gameScoresMap: Map<string, GameScoreDoc>;
	readonly gamePeriodScoresMap: Map<string, GamePeriodScoreDoc>;
	readonly runTokensMap: Map<string, RunTokenDoc>;
	readonly scoreReceiptsMap: Map<string, ScoreReceiptDoc>;
	readonly progressWrites: Map<string, GameProgressWrite>;
	readonly rateLimitsMap: Map<string, { count: number; expiresAtMs: number }>;
}

export function createInMemoryUsersRepo(
	usersMap: Map<string, UserDoc>,
	sessionsMap: Map<string, SessionDoc>
): UserRepository {
	return {
		findById: (id) => Promise.resolve(usersMap.get(id) ?? null),
		findByHandleLower: (handleLower) =>
			Promise.resolve(
				Array.from(usersMap.values()).find((u) => u.handleLower === handleLower) ?? null
			),
		findByGoogleSubHash: (hash) =>
			Promise.resolve(Array.from(usersMap.values()).find((u) => u.googleSubHash === hash) ?? null),
		findByEmailHash: (hash) =>
			Promise.resolve(Array.from(usersMap.values()).find((u) => u.emailHash === hash) ?? null),
		createUser: (doc) => {
			for (const existing of usersMap.values()) {
				if (existing.handleLower === doc.handleLower) {
					return Promise.reject(new DuplicateKeyError('handle'));
				}
				if (doc.emailHash && existing.emailHash === doc.emailHash) {
					return Promise.reject(new DuplicateKeyError('email'));
				}
				if (doc.googleSubHash && existing.googleSubHash === doc.googleSubHash) {
					return Promise.reject(new DuplicateKeyError('googleSub'));
				}
			}
			usersMap.set(doc._id, doc);
			return Promise.resolve();
		},
		linkGoogleAccount: (userId, googleSubHash, emailEncrypted, emailHash) => {
			for (const existing of usersMap.values()) {
				if (existing._id !== userId && existing.googleSubHash === googleSubHash) {
					return Promise.reject(new DuplicateKeyError('googleSub'));
				}
			}
			const existing = usersMap.get(userId);
			if (existing && existing.emailVerified) {
				usersMap.set(userId, {
					...existing,
					googleSubHash,
					emailEncrypted,
					emailHash,
					updatedAt: new Date()
				});
			}
			return Promise.resolve();
		},
		createSession: (doc) => {
			sessionsMap.set(doc.tokenHash, doc);
			return Promise.resolve();
		},
		findValidSessionByTokenHash: (tokenHash, now) => {
			const s = sessionsMap.get(tokenHash);
			return Promise.resolve(s && s.expiresAt.getTime() > now.getTime() ? s : null);
		},
		deleteSessionByTokenHash: (tokenHash) => {
			sessionsMap.delete(tokenHash);
			return Promise.resolve();
		},
		deleteSessionsForUser: (userId) => {
			for (const [k, s] of sessionsMap) {
				if (s.userId === userId) sessionsMap.delete(k);
			}
			return Promise.resolve();
		}
	};
}

function purgeByUser<T extends { readonly userId: string }>(
	map: Map<string, T>,
	userId: string
): void {
	for (const [k, v] of map) {
		if (v.userId === userId) map.delete(k);
	}
}

export function createInMemoryProfileRepo(state: AuthReposState): AccountProfileRepository {
	return {
		updateProfile: (userId, patch) => {
			const existing = state.usersMap.get(userId);
			if (!existing) return Promise.resolve(null);
			for (const other of state.usersMap.values()) {
				if (other._id === userId) continue;
				if (patch.handleLower && other.handleLower === patch.handleLower) {
					return Promise.reject(new DuplicateKeyError('handle'));
				}
				if (patch.emailHash && other.emailHash === patch.emailHash) {
					return Promise.reject(new DuplicateKeyError('email'));
				}
			}
			const updated: UserDoc = { ...existing, ...patch, updatedAt: new Date() };
			state.usersMap.set(userId, updated);
			return Promise.resolve(updated);
		},
		updatePasswordHash: (userId, passwordHash) => {
			const existing = state.usersMap.get(userId);
			if (existing) {
				state.usersMap.set(userId, { ...existing, passwordHash, updatedAt: new Date() });
			}
			return Promise.resolve();
		},
		cascadeHandleUpdate: (userId, handle) => {
			const ranking = state.globalRankingsMap.get(userId);
			if (ranking) {
				state.globalRankingsMap.set(userId, { ...ranking, handle, updatedAt: new Date() });
			}
			for (const [k, s] of state.gameScoresMap) {
				if (s.userId === userId) state.gameScoresMap.set(k, { ...s, handle });
			}
			for (const [k, s] of state.gamePeriodScoresMap) {
				if (s.userId === userId) state.gamePeriodScoresMap.set(k, { ...s, handle });
			}
			return Promise.resolve();
		},
		exportAccountData: (userId) => {
			const user = state.usersMap.get(userId);
			if (!user) return Promise.resolve(null);
			return Promise.resolve({
				user,
				globalRanking: state.globalRankingsMap.get(userId) ?? null,
				gameStates: Array.from(state.gameStatesMap.values()).filter((s) => s.userId === userId),
				gameScores: Array.from(state.gameScoresMap.values()).filter((s) => s.userId === userId),
				scoreReceipts: Array.from(state.scoreReceiptsMap.values()).filter(
					(s) => s.userId === userId
				),
				progressWrites: [...state.progressWrites.values()].filter(
					(write) => write.userId === userId
				),
				supportTickets: Array.from(state.supportTicketsMap.values()).filter(
					(t) => t.userId === userId || (user.emailHash && t.replyEmailHash === user.emailHash)
				)
			});
		},
		deleteAccountCascade: (userId, emailHash) => {
			state.usersMap.delete(userId);
			state.globalRankingsMap.delete(userId);
			purgeByUser(state.sessionsMap, userId);
			purgeByUser(state.authTokensMap, userId);
			purgeByUser(state.gameStatesMap, userId);
			purgeByUser(state.gameScoresMap, userId);
			purgeByUser(state.gamePeriodScoresMap, userId);
			purgeByUser(state.runTokensMap, userId);
			purgeByUser(state.scoreReceiptsMap, userId);
			purgeByUser(state.progressWrites, userId);
			for (const [k, v] of state.supportTicketsMap) {
				if (v.userId === userId || (emailHash && v.replyEmailHash === emailHash)) {
					state.supportTicketsMap.delete(k);
				}
			}
			return Promise.resolve(true);
		}
	};
}

export function createInMemoryAuthAndSupportRepos(
	authTokensMap: Map<string, AuthTokenDoc>,
	supportTicketsMap: Map<string, SupportTicketDoc>,
	rateLimitsMap: Map<string, { count: number; expiresAtMs: number }>
): {
	authTokens: AuthTokenRepository;
	support: SupportTicketRepository;
	rateLimits: RateLimitRepository;
} {
	return {
		authTokens: {
			createToken: (doc) => {
				authTokensMap.set(doc.tokenHash, doc);
				return Promise.resolve();
			},
			invalidateUserTokens: (userId, kind, now) => {
				for (const [k, t] of authTokensMap) {
					if (t.userId === userId && t.kind === kind && t.usedAt === null) {
						authTokensMap.set(k, { ...t, usedAt: now });
					}
				}
				return Promise.resolve();
			},
			consumeValidToken: (tokenHash, kind, now) => {
				const token = authTokensMap.get(tokenHash);
				if (
					!token ||
					token.kind !== kind ||
					token.usedAt !== null ||
					token.expiresAt.getTime() <= now.getTime()
				) {
					return Promise.resolve(null);
				}
				authTokensMap.set(tokenHash, { ...token, usedAt: now });
				return Promise.resolve(token);
			}
		},
		support: {
			createTicket: (doc) => {
				supportTicketsMap.set(doc._id, doc);
				return Promise.resolve();
			},
			markTicketMailSent: (id, sent) => {
				const existing = supportTicketsMap.get(id);
				if (existing) supportTicketsMap.set(id, { ...existing, mailSent: sent });
				return Promise.resolve();
			}
		},
		rateLimits: {
			consumeSlot: ({ bucketKey, limit, windowMs, nowMs }) => {
				const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
				const windowKey = `${bucketKey}:${windowStartMs}`;
				const expiresAtMs = windowStartMs + windowMs;
				const retryAfterSec = Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1000));
				const current = rateLimitsMap.get(windowKey);
				const nextCount = current && current.expiresAtMs > nowMs ? current.count + 1 : 1;
				rateLimitsMap.set(windowKey, { count: nextCount, expiresAtMs });
				return Promise.resolve({
					allowed: nextCount <= limit,
					remaining: Math.max(0, limit - nextCount),
					retryAfterSec
				});
			}
		}
	};
}
