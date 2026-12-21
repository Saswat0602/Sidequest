import { describe, expect, it } from 'vitest';
import { maskEmailAddress, parseAccountPreferences } from '#lib/platform/profile/types.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { MailMessage, MailSender } from '#lib/server/email/mailer.js';
import type {
	AccountProfileRepository,
	AuthTokenDoc,
	AuthTokenRepository,
	SessionDoc,
	SupportTicketDoc,
	SupportTicketRepository,
	UserDoc,
	UserRepository
} from '#lib/server/repositories/types.js';
import {
	confirmEmailVerificationToken,
	confirmPasswordResetToken,
	loginLocalUser,
	registerLocalUser,
	requestPasswordResetForIdentifier,
	resolveUserBySessionToken
} from '#lib/server/services/auth-service.js';
import {
	deleteUserAccount,
	exportUserAccountData,
	loadAccountProfile,
	updateAccountPassword,
	updateAccountProfileDetails
} from '#lib/server/services/profile-service.js';
import { submitSupportTicket } from '#lib/server/services/support-service.js';

const TEST_CONFIG: ServerAuthConfig = {
	mongoUri: 'mongodb://localhost:27017',
	mongoDbName: 'side_quest_test',
	sessionSecret: 'test-session-secret-0123456789abcdef',
	encryptionKey: 'test-encryption-key-0123456789abcdef',
	googleClientId: '',
	googleClientSecret: '',
	smtp: {
		host: 'smtp.test',
		port: 587,
		user: 'dev@sidequest.test',
		pass: 'pass',
		from: 'dev@sidequest.test'
	}
};

function createTestRepos() {
	const userMap = new Map<string, UserDoc>();
	const sessionMap = new Map<string, SessionDoc>();
	const tokenList: AuthTokenDoc[] = [];
	const ticketMap = new Map<string, SupportTicketDoc>();
	const cascadedHandles: string[] = [];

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
		},
		deleteSessionsForUser: (userId) => {
			for (const [k, s] of sessionMap.entries()) {
				if (s.userId === userId) sessionMap.delete(k);
			}
			return Promise.resolve();
		}
	};

	const profiles: AccountProfileRepository = {
		updateProfile: (userId, patch) => {
			const existing = userMap.get(userId);
			if (!existing) return Promise.resolve(null);
			const next: UserDoc = { ...existing, ...patch, updatedAt: new Date() };
			userMap.set(userId, next);
			return Promise.resolve(next);
		},
		updatePasswordHash: (userId, passwordHash) => {
			const existing = userMap.get(userId);
			if (existing) userMap.set(userId, { ...existing, passwordHash, updatedAt: new Date() });
			return Promise.resolve();
		},
		cascadeHandleUpdate: (_userId, handle) => {
			cascadedHandles.push(handle);
			return Promise.resolve();
		},
		exportAccountData: (userId) => {
			const user = userMap.get(userId);
			if (!user) return Promise.resolve(null);
			const supportTickets = Array.from(ticketMap.values()).filter(
				(t) => t.userId === userId || (user.emailHash && t.replyEmailHash === user.emailHash)
			);
			return Promise.resolve({
				user,
				globalRanking: null,
				gameStates: [],
				gameScores: [],
				scoreReceipts: [],
				supportTickets
			});
		},
		deleteAccountCascade: (userId, emailHash) => {
			userMap.delete(userId);
			for (const [k, s] of sessionMap.entries()) {
				if (s.userId === userId) sessionMap.delete(k);
			}
			for (let i = tokenList.length - 1; i >= 0; i -= 1) {
				if (tokenList[i].userId === userId) tokenList.splice(i, 1);
			}
			for (const [id, t] of ticketMap.entries()) {
				if (t.userId === userId || (emailHash && t.replyEmailHash === emailHash)) {
					ticketMap.delete(id);
				}
			}
			return Promise.resolve(true);
		}
	};

	const authTokens: AuthTokenRepository = {
		createToken: (doc) => {
			tokenList.push(doc);
			return Promise.resolve();
		},
		invalidateUserTokens: (userId, kind, now) => {
			for (let i = 0; i < tokenList.length; i += 1) {
				if (tokenList[i].userId === userId && tokenList[i].kind === kind && !tokenList[i].usedAt) {
					tokenList[i] = { ...tokenList[i], usedAt: now };
				}
			}
			return Promise.resolve();
		},
		consumeValidToken: (tokenHash, kind, now) => {
			const idx = tokenList.findIndex(
				(t) =>
					t.tokenHash === tokenHash &&
					t.kind === kind &&
					t.usedAt === null &&
					t.expiresAt.getTime() > now.getTime()
			);
			if (idx === -1) return Promise.resolve(null);
			const hit = tokenList[idx];
			tokenList[idx] = { ...hit, usedAt: now };
			return Promise.resolve(hit);
		}
	};

	const support: SupportTicketRepository = {
		createTicket: (doc) => {
			ticketMap.set(doc._id, doc);
			return Promise.resolve();
		},
		markTicketMailSent: (id, sent) => {
			const doc = ticketMap.get(id);
			if (doc) ticketMap.set(id, { ...doc, mailSent: sent });
			return Promise.resolve();
		}
	};

	const sentMail: MailMessage[] = [];
	const mailer: MailSender = {
		send: (msg) => {
			sentMail.push(msg);
			return Promise.resolve({ sent: true });
		}
	};

	return {
		users,
		profiles,
		authTokens,
		support,
		mailer,
		sentMail,
		sessionMap,
		ticketMap,
		cascadedHandles
	};
}

describe('Account profile, email verification, password reset & support service', () => {
	it('registers optional encrypted email, verifies single-use token, and resets forgotten password', async () => {
		const env = createTestRepos();
		const reg = await registerLocalUser(env.users, 'driver_x', 'Password123!', {
			emailInput: 'Player.One@Example.com',
			ageConfirmed: true,
			termsAccepted: true,
			config: TEST_CONFIG,
			tokenRepo: env.authTokens,
			mailer: env.mailer,
			origin: 'https://sidequest.test'
		});
		expect(reg.ok).toBe(true);
		if (!reg.ok) return;

		await new Promise((r) => setTimeout(r, 10));
		const verifyMail = env.sentMail.find((m) => m.subject.includes('Verify your Side Quest'));
		expect(verifyMail).toBeDefined();
		const verifyTokenMatch = verifyMail?.text.match(/verify-email\?token=([^\s]+)/);
		expect(verifyTokenMatch?.[1]).toBeTruthy();

		const rawVerifyToken = decodeURIComponent(verifyTokenMatch![1]);
		const confirmed = await confirmEmailVerificationToken({
			profileRepo: env.profiles,
			tokenRepo: env.authTokens,
			rawToken: rawVerifyToken
		});
		expect(confirmed).toEqual({ ok: true, handle: 'driver_x' });

		// Token is strictly single-use
		const reuse = await confirmEmailVerificationToken({
			profileRepo: env.profiles,
			tokenRepo: env.authTokens,
			rawToken: rawVerifyToken
		});
		expect(reuse.ok).toBe(false);

		const loaded = await loadAccountProfile(env.users, reg.user.id, TEST_CONFIG);
		expect(loaded?.emailVerified).toBe(true);
		expect(loaded?.maskedEmail).toBe(maskEmailAddress('player.one@example.com'));

		// Request reset link -> reset password -> sessions invalidated -> new login succeeds
		await requestPasswordResetForIdentifier({
			userRepo: env.users,
			tokenRepo: env.authTokens,
			mailer: env.mailer,
			config: TEST_CONFIG,
			identifier: 'player.one@example.com',
			origin: 'https://sidequest.test'
		});
		const resetMail = env.sentMail.find((m) => m.subject.includes('Reset your Side Quest'));
		const resetTokenMatch = resetMail?.text.match(/reset-password\?token=([^\s]+)/);
		const rawResetToken = decodeURIComponent(resetTokenMatch![1]);

		const resetRes = await confirmPasswordResetToken({
			userRepo: env.users,
			profileRepo: env.profiles,
			tokenRepo: env.authTokens,
			rawToken: rawResetToken,
			newPassword: 'NewPassword99!'
		});
		expect(resetRes.ok).toBe(true);
		expect(env.sessionMap.size).toBe(0);

		const newLogin = await loginLocalUser(env.users, 'driver_x', 'NewPassword99!');
		expect(newLogin.ok).toBe(true);
	});

	it('updates handle cascade, clamps preferences, changes password cleanly, and logs encrypted support tickets', async () => {
		const env = createTestRepos();
		const reg = await registerLocalUser(env.users, 'racer_old', 'Password123!', {
			ageConfirmed: true,
			termsAccepted: true,
			config: TEST_CONFIG
		});
		expect(reg.ok).toBe(true);
		if (!reg.ok) return;

		const updated = await updateAccountProfileDetails({
			userRepo: env.users,
			profileRepo: env.profiles,
			tokenRepo: env.authTokens,
			mailer: env.mailer,
			config: TEST_CONFIG,
			userId: reg.user.id,
			origin: 'https://sidequest.test',
			body: {
				handle: 'racer_new',
				bio: 'Apex specialist',
				avatarEmblem: 'orbit',
				accentPreset: 'forest',
				preferences: {
					theme: 'night',
					screenShake: false,
					audioMuted: true,
					bgmVolume: 1.8,
					sfxVolume: -0.4,
					touchControls: 'always',
					controlHints: false
				}
			}
		});
		expect(updated.ok).toBe(true);
		if (!updated.ok) return;
		expect(updated.handleChanged).toBe(true);
		expect(env.cascadedHandles).toEqual(['racer_new']);
		expect(updated.profile.preferences).toEqual({
			theme: 'night',
			screenShake: false,
			audioMuted: true,
			bgmVolume: 1,
			sfxVolume: 0,
			touchControls: 'always',
			controlHints: false
		});

		const wrongPwd = await updateAccountPassword({
			userRepo: env.users,
			profileRepo: env.profiles,
			userId: reg.user.id,
			currentPassword: 'wrong',
			newPassword: 'BetterPassword88!'
		});
		expect(wrongPwd.ok).toBe(false);

		const okPwd = await updateAccountPassword({
			userRepo: env.users,
			profileRepo: env.profiles,
			userId: reg.user.id,
			currentPassword: 'Password123!',
			newPassword: 'BetterPassword88!'
		});
		expect(okPwd.ok).toBe(true);
		if (okPwd.ok) {
			expect(await resolveUserBySessionToken(env.users, reg.sessionToken)).toBeNull();
			expect((await resolveUserBySessionToken(env.users, okPwd.sessionToken))?.id).toBe(
				reg.user.id
			);
		}

		const parsedPrefs = parseAccountPreferences({ theme: 'night', bgmVolume: 0.4 });
		expect(parsedPrefs.theme).toBe('night');
		expect(parsedPrefs.bgmVolume).toBe(0.4);

		const ticketRes = await submitSupportTicket({
			supportRepo: env.support,
			mailer: env.mailer,
			config: TEST_CONFIG,
			user: reg.user,
			body: {
				category: 'Audio / Performance',
				replyEmail: 'helpme@example.com',
				subject: 'BGM balance feedback',
				message: 'Could BGM default down slightly when testing headphones?'
			}
		});
		expect(ticketRes.ok).toBe(true);
		if (ticketRes.ok) {
			const stored = env.ticketMap.get(ticketRes.ticketId);
			expect(stored?.mailSent).toBe(true);
			expect(stored?.replyEmailEncrypted.startsWith('v1:')).toBe(true);
		}

		// GDPR account export returns decrypted email/ticket details without password hashes
		const exported = await exportUserAccountData({
			profileRepo: env.profiles,
			config: TEST_CONFIG,
			userId: reg.user.id
		});
		expect(exported).not.toBeNull();
		expect(exported?.account.handle).toBe('racer_new');
		expect(exported?.supportTickets).toHaveLength(1);
		expect(exported?.supportTickets[0]?.replyEmail).toBe('helpme@example.com');
		expect(JSON.stringify(exported)).not.toContain('passwordHash');

		// Account deletion validates handle confirmation and cascades across all stores
		const badDelete = await deleteUserAccount({
			userRepo: env.users,
			profileRepo: env.profiles,
			userId: reg.user.id,
			confirmHandle: 'wrong_handle'
		});
		expect(badDelete).toMatchObject({ ok: false, status: 400 });

		const deleted = await deleteUserAccount({
			userRepo: env.users,
			profileRepo: env.profiles,
			userId: reg.user.id,
			confirmHandle: 'racer_new'
		});
		expect(deleted).toEqual({ ok: true, deleted: true });
		expect(await env.users.findById(reg.user.id)).toBeNull();
		expect(env.sessionMap.size).toBe(0);
		expect(env.ticketMap.size).toBe(0);

		// Support returns honest 503 when both database persistence and SMTP delivery fail
		const offlineSupport = await submitSupportTicket({
			supportRepo: null,
			mailer: { send: () => Promise.resolve({ sent: false }) },
			config: TEST_CONFIG,
			user: null,
			body: {
				category: 'Bug Report',
				replyEmail: 'guest@example.com',
				subject: 'Offline test',
				message: 'Checking honest 503 when both persistence and email are unavailable.'
			}
		});
		expect(offlineSupport).toMatchObject({ ok: false, status: 503 });
	});
});
