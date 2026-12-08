import { describe, expect, it } from 'vitest';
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
import type { SessionDoc, UserDoc, UserRepository } from '#lib/server/repositories/types.js';
import {
	authenticateGoogleProfile,
	loginLocalUser,
	registerLocalUser,
	resolveUserBySessionToken
} from '#lib/server/services/auth-service.js';
function createMemoryUsers(): UserRepository {
	const userMap = new Map<string, UserDoc>();
	const sessionMap = new Map<string, SessionDoc>();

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

	return users;
}

const TEST_CONFIG: ServerAuthConfig = {
	mongoUri: 'mongodb://localhost:27017',
	mongoDbName: 'side_quest_test',
	sessionSecret: 'test-session-secret-0123456789abcdef',
	encryptionKey: 'test-encryption-key-0123456789abcdef',
	googleClientId: 'cid',
	googleClientSecret: 'csecret'
};

describe('Server crypto, auth, Google OAuth services', () => {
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
		const users = createMemoryUsers();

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
});
