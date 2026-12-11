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
import {
	MAX_SCORE_BODY_BYTES,
	readBoundedJsonBody,
	sanitizeRedirectPath
} from '#lib/server/auth/request-helpers.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import {
	DuplicateKeyError,
	type SessionDoc,
	type UserDoc,
	type UserRepository
} from '#lib/server/repositories/types.js';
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
	it('hashes passwords with salted async scrypt and encrypts PII with AES-256-GCM', async () => {
		const h1 = await hashPassword('CorrectHorse99!');
		const h2 = await hashPassword('CorrectHorse99!');
		expect(h1).not.toBe(h2);
		expect(await verifyPassword('CorrectHorse99!', h1)).toBe(true);
		expect(await verifyPassword('WrongPassword!', h1)).toBe(false);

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

		const noConsent = await registerLocalUser(users, 'Kerb_Ace', 'StrongPass123');
		expect(noConsent).toMatchObject({ ok: false, status: 400 });

		const reg = await registerLocalUser(users, 'Kerb_Ace', 'StrongPass123', {
			ageConfirmed: true,
			termsAccepted: true
		});
		expect(reg.ok).toBe(true);
		if (!reg.ok) return;

		const createdRecord = await users.findById(reg.user.id);
		expect(createdRecord?.ageConfirmedAt).toBeInstanceOf(Date);
		expect(createdRecord?.termsAcceptedAt).toBeInstanceOf(Date);

		const dup = await registerLocalUser(users, 'kerb_ace', 'StrongPass123', {
			ageConfirmed: true,
			termsAccepted: true
		});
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

		const googleNoConsent = await authenticateGoogleProfile(
			users,
			{ sub: 'g-1', email: 'pro@example.com', emailVerified: true, name: 'Pro Driver' },
			TEST_CONFIG
		);
		expect(googleNoConsent).toMatchObject({ ok: false, status: 400 });

		const googleOk = await authenticateGoogleProfile(
			users,
			{ sub: 'g-1', email: 'pro@example.com', emailVerified: true, name: 'Pro Driver' },
			TEST_CONFIG,
			{ consentAccepted: true }
		);
		expect(googleOk.ok).toBe(true);
		if (!googleOk.ok) return;
		expect(googleOk.user.authProvider).toBe('google');
		expect(googleOk.user.hasEmail).toBe(true);

		// Existing Google accounts can sign back in without re-submitting new-account consent
		const googleReturning = await authenticateGoogleProfile(
			users,
			{ sub: 'g-1', email: 'pro@example.com', emailVerified: true, name: 'Pro Driver' },
			TEST_CONFIG
		);
		expect(googleReturning.ok).toBe(true);
	});

	it('blocks Google OAuth auto-linking onto an unverified local account (pre-hijack guard)', async () => {
		const users = createMemoryUsers();
		const reg = await registerLocalUser(users, 'Victim_One', 'StrongPass123', {
			emailInput: 'victim@example.com',
			ageConfirmed: true,
			termsAccepted: true,
			config: TEST_CONFIG
		});
		expect(reg.ok).toBe(true);
		if (!reg.ok) return;
		expect(reg.user.emailVerified).toBe(false);

		const hijackAttempt = await authenticateGoogleProfile(
			users,
			{
				sub: 'attacker-google-sub',
				email: 'victim@example.com',
				emailVerified: true,
				name: 'Attacker'
			},
			TEST_CONFIG
		);
		expect(hijackAttempt).toMatchObject({ ok: false, status: 409 });

		const victimRecord = await users.findById(reg.user.id);
		expect(victimRecord?.googleSubHash).toBeNull();
	});

	it('maps concurrent E11000 registration collisions to 409 and retries Google handle collisions', async () => {
		const baseRepo = createMemoryUsers();
		let createCalls = 0;
		const racingRepo: UserRepository = {
			...baseRepo,
			createUser: async (user) => {
				createCalls += 1;
				if (createCalls === 1) {
					throw new DuplicateKeyError('handle');
				}
				return baseRepo.createUser(user);
			}
		};

		const dupReg = await registerLocalUser(racingRepo, 'Race_Handle', 'StrongPass123', {
			ageConfirmed: true,
			termsAccepted: true
		});
		expect(dupReg).toMatchObject({ ok: false, status: 409 });

		createCalls = 0;
		const oauthRetry = await authenticateGoogleProfile(
			racingRepo,
			{
				sub: 'g-retry-sub',
				email: 'retry@example.com',
				emailVerified: true,
				name: 'Retry Driver'
			},
			TEST_CONFIG,
			{ consentAccepted: true }
		);
		expect(oauthRetry.ok).toBe(true);
		expect(createCalls).toBe(2);
	});

	it('sanitizes OAuth next redirects against backslash, protocol-relative, and control characters', () => {
		expect(sanitizeRedirectPath('/games/kerb-racing?mode=tt')).toBe('/games/kerb-racing?mode=tt');
		expect(sanitizeRedirectPath('/\\evil.com')).toBe('/');
		expect(sanitizeRedirectPath('//evil.com')).toBe('/');
		expect(sanitizeRedirectPath('https://evil.com')).toBe('/');
		expect(sanitizeRedirectPath('/profile\r\nLocation: https://evil.com')).toBe('/');
		expect(sanitizeRedirectPath(null)).toBe('/');
	});

	it('enforces application/json Content-Type (415) and 8 KB body limit (413) on score submissions', async () => {
		const nonJson = new Request('https://sidequest.example/api/games/kerb-racing/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'text/plain' },
			body: '{"value":100}'
		});
		expect(await readBoundedJsonBody(nonJson, MAX_SCORE_BODY_BYTES)).toMatchObject({
			ok: false,
			status: 415
		});

		const huge = new Request('https://sidequest.example/api/games/kerb-racing/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ pad: 'a'.repeat(MAX_SCORE_BODY_BYTES + 200) })
		});
		expect(await readBoundedJsonBody(huge, MAX_SCORE_BODY_BYTES)).toMatchObject({
			ok: false,
			status: 413
		});

		const valid = new Request('https://sidequest.example/api/games/kerb-racing/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json; charset=utf-8' },
			body: JSON.stringify({ boardKey: 'club-circuit:race', value: 25000 })
		});
		expect(await readBoundedJsonBody(valid, MAX_SCORE_BODY_BYTES)).toMatchObject({
			ok: true,
			parsed: { boardKey: 'club-circuit:race', value: 25000 }
		});
	});
});
