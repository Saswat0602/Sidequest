import { describe, expect, it } from 'vitest';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import type { GlobalRankingRow, KerbTrackLeaderboardRow } from '#lib/platform/leaderboard/types.js';
import {
	decryptSensitiveText,
	encryptSensitiveText,
	hashPassword,
	hmacBlindIndex,
	signCookieValue,
	verifyPassword,
	verifySignedCookieValue
} from '#lib/server/auth/crypto.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type {
	GlobalLeaderboardRepository,
	GlobalRankingDoc,
	KerbCareerDoc,
	KerbRacingRepository,
	KerbTrackRecordDoc,
	SessionDoc,
	UserDoc,
	UserRepository
} from '#lib/server/repositories/types.js';
import {
	authenticateGoogleProfile,
	loginLocalUser,
	registerLocalUser,
	resolveUserBySessionToken
} from '#lib/server/services/auth-service.js';
import {
	computeGlobalRankingFromCareer,
	mergeCareerSaves,
	submitKerbRecord
} from '#lib/server/services/kerb-racing-sync-service.js';

function createMemoryRepos(): {
	users: UserRepository;
	global: GlobalLeaderboardRepository;
	kerb: KerbRacingRepository;
} {
	const userMap = new Map<string, UserDoc>();
	const sessionMap = new Map<string, SessionDoc>();
	const globalMap = new Map<string, GlobalRankingDoc>();
	const careerMap = new Map<string, KerbCareerDoc>();
	const recordMap = new Map<string, KerbTrackRecordDoc>();

	const users: UserRepository = {
		findById: (id) => Promise.resolve(userMap.get(id) ?? null),
		findByHandleLower: (h) =>
			Promise.resolve(Array.from(userMap.values()).find((u) => u.handleLower === h) ?? null),
		findByGoogleSubHash: (hash) =>
			Promise.resolve(Array.from(userMap.values()).find((u) => u.googleSubHash === hash) ?? null),
		findByEmailHash: (hash) =>
			Promise.resolve(Array.from(userMap.values()).find((u) => u.emailHash === hash) ?? null),
		createUser: (doc) => {
			userMap.set(doc._id, doc);
			return Promise.resolve();
		},
		linkGoogleAccount: (userId, googleSubHash, emailEncrypted, emailHash) => {
			const existing = userMap.get(userId);
			if (existing) {
				userMap.set(userId, { ...existing, googleSubHash, emailEncrypted, emailHash });
			}
			return Promise.resolve();
		},
		createSession: (doc) => {
			sessionMap.set(doc.tokenHash, doc);
			return Promise.resolve();
		},
		findValidSessionByTokenHash: (tokenHash, now) => {
			const s = sessionMap.get(tokenHash);
			return Promise.resolve(s && s.expiresAt.getTime() > now.getTime() ? s : null);
		},
		deleteSessionByTokenHash: (tokenHash) => {
			sessionMap.delete(tokenHash);
			return Promise.resolve();
		}
	};

	const global: GlobalLeaderboardRepository = {
		getUserRanking: (userId) => Promise.resolve(globalMap.get(userId) ?? null),
		upsertRanking: (doc) => {
			globalMap.set(doc.userId, doc);
			return Promise.resolve();
		},
		getTopRankings: (limit): Promise<GlobalRankingRow[]> =>
			Promise.resolve(
				Array.from(globalMap.values())
					.sort((a, b) => b.arcadePoints - a.arcadePoints)
					.slice(0, limit)
					.map((d, i) => ({
						rank: i + 1,
						userId: d.userId,
						handle: d.handle,
						arcadePoints: d.arcadePoints,
						goldMedals: d.goldMedals,
						silverMedals: d.silverMedals,
						bronzeMedals: d.bronzeMedals,
						raceWins: d.raceWins,
						updatedAt: d.updatedAt.toISOString()
					}))
			)
	};

	const kerb: KerbRacingRepository = {
		getCareer: (uid) => Promise.resolve(careerMap.get(uid) ?? null),
		saveCareer: (doc) => {
			careerMap.set(doc.userId, doc);
			return Promise.resolve();
		},
		getUserTrackRecord: (uid, trackId, mode) =>
			Promise.resolve(recordMap.get(`${uid}:${trackId}:${mode}`) ?? null),
		upsertTrackRecord: (doc) => {
			recordMap.set(`${doc.userId}:${doc.trackId}:${doc.mode}`, doc);
			return Promise.resolve();
		},
		getTrackLeaderboard: (trackId, mode, limit): Promise<KerbTrackLeaderboardRow[]> =>
			Promise.resolve(
				Array.from(recordMap.values())
					.filter((r) => r.trackId === trackId && r.mode === mode)
					.sort((a, b) => a.bestLapMs - b.bestLapMs)
					.slice(0, limit)
					.map((r, i) => ({
						rank: i + 1,
						userId: r.userId,
						handle: r.handle,
						trackId: r.trackId,
						mode: r.mode,
						carId: r.carId,
						liveryHex: r.liveryHex,
						bestLapMs: r.bestLapMs,
						medal: r.medal,
						bestPosition: r.bestPosition,
						updatedAt: r.updatedAt.toISOString()
					}))
			)
	};

	return { users, global, kerb };
}

const TEST_CONFIG: ServerAuthConfig = {
	mongoUri: 'mongodb://localhost:27017',
	mongoDbName: 'side_quest_test',
	sessionSecret: 'test-session-secret-0123456789abcdef',
	encryptionKey: 'test-encryption-key-0123456789abcdef',
	googleClientId: 'cid',
	googleClientSecret: 'csecret'
};

describe('Server crypto, auth, Google OAuth & MongoDB sync services', () => {
	it('hashes passwords with salted scrypt and encrypts PII with AES-256-GCM', () => {
		const h1 = hashPassword('CorrectHorse99!');
		const h2 = hashPassword('CorrectHorse99!');
		expect(h1).not.toBe(h2);
		expect(verifyPassword('CorrectHorse99!', h1)).toBe(true);
		expect(verifyPassword('WrongPassword!', h1)).toBe(false);

		const cipher = encryptSensitiveText('driver@example.com', TEST_CONFIG.encryptionKey);
		expect(cipher).not.toContain('driver@example.com');
		expect(decryptSensitiveText(cipher, TEST_CONFIG.encryptionKey)).toBe('driver@example.com');
		expect(decryptSensitiveText(`${cipher}tampered`, TEST_CONFIG.encryptionKey)).toBeNull();
		expect(decryptSensitiveText(cipher, 'wrong-key')).toBeNull();

		expect(hmacBlindIndex('Driver@Example.com ', TEST_CONFIG.encryptionKey)).toBe(
			hmacBlindIndex('driver@example.com', TEST_CONFIG.encryptionKey)
		);

		const signed = signCookieValue('tok_123', TEST_CONFIG.sessionSecret);
		expect(verifySignedCookieValue(signed, TEST_CONFIG.sessionSecret)).toBe('tok_123');
		expect(verifySignedCookieValue(`${signed}x`, TEST_CONFIG.sessionSecret)).toBeNull();
	});

	it('registers, logs in, authenticates Google OAuth profiles, and resolves sessions', async () => {
		const { users } = createMemoryRepos();

		const reg = await registerLocalUser(users, 'Kerb_Ace', 'StrongPass123');
		expect(reg.ok).toBe(true);
		if (!reg.ok) return;

		const dup = await registerLocalUser(users, 'kerb_ace', 'StrongPass123');
		expect(dup.ok).toBe(false);

		const badLogin = await loginLocalUser(users, 'Kerb_Ace', 'WrongPass');
		expect(badLogin.ok).toBe(false);

		const goodLogin = await loginLocalUser(users, 'Kerb_Ace', 'StrongPass123');
		expect(goodLogin.ok).toBe(true);
		if (!goodLogin.ok) return;

		const resolved = await resolveUserBySessionToken(users, goodLogin.sessionToken);
		expect(resolved?.handle).toBe('Kerb_Ace');

		const unverified = await authenticateGoogleProfile(
			users,
			{ sub: 'g-1', email: 'unverified@example.com', emailVerified: false, name: 'Test' },
			TEST_CONFIG
		);
		expect(unverified.ok).toBe(false);

		const googleOk = await authenticateGoogleProfile(
			users,
			{ sub: 'g-1', email: 'pro@example.com', emailVerified: true, name: 'Pro Driver' },
			TEST_CONFIG
		);
		expect(googleOk.ok).toBe(true);
		if (!googleOk.ok) return;
		expect(googleOk.user.authProvider).toBe('google');
		expect(googleOk.user.hasEmail).toBe(true);
	});

	it('merges career saves, rejects impossible lap times, and computes global arcade points', async () => {
		const { global, kerb } = createMemoryRepos();
		const user = {
			id: 'u1',
			handle: 'SideQuestPro',
			authProvider: 'local' as const,
			hasEmail: false
		};

		const local = createDefaultCareerSave(TRACK_CATALOG);
		const cloud = {
			...createDefaultCareerSave(TRACK_CATALOG),
			records: {
				...createDefaultCareerSave(TRACK_CATALOG).records,
				'club-circuit': { bestLapSeconds: 22.5, medal: 'silver' as const, completedLaps: 4 }
			}
		};
		const merged = mergeCareerSaves(local, cloud, TRACK_CATALOG);
		expect(merged.records['club-circuit']?.medal).toBe('silver');
		expect(merged.records['club-circuit']?.bestLapSeconds).toBe(22.5);

		// Reject forged 1.5s lap time
		const cheated = await submitKerbRecord(kerb, global, user, {
			trackId: 'club-circuit',
			mode: 'race',
			carId: 'v10',
			liveryId: 'crimson',
			handling: 'pro',
			lapTimeSeconds: 1.5,
			playerPosition: 1
		});
		expect(cheated.ok).toBe(false);

		// Accept valid Gold lap + P1 race win
		const valid = await submitKerbRecord(kerb, global, user, {
			trackId: 'club-circuit',
			mode: 'race',
			carId: 'gt3',
			liveryId: 'crimson',
			handling: 'sport',
			lapTimeSeconds: 20.5,
			playerPosition: 1
		});
		expect(valid.ok).toBe(true);
		if (!valid.ok) return;
		expect(valid.isNewTrackBest).toBe(true);
		expect(valid.globalRankings[0]?.arcadePoints).toBe(150); // 100 gold + 10 completed + 40 win

		const pts = computeGlobalRankingFromCareer(user, valid.career, 1, TRACK_CATALOG);
		expect(pts.goldMedals).toBe(1);
		expect(pts.raceWins).toBe(1);
	});
});
