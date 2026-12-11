import { randomUUID } from 'node:crypto';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import {
	decryptSensitiveText,
	encryptSensitiveText,
	generateOpaqueToken,
	hashPassword,
	hashSessionToken,
	hmacBlindIndex,
	verifyPassword
} from '#lib/server/auth/crypto.js';
import type { GoogleUserProfile } from '#lib/server/auth/google.js';
import { SESSION_TTL_SECONDS } from '#lib/server/auth/session-cookie.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { MailSender } from '#lib/server/email/mailer.js';
import {
	buildPasswordResetEmail,
	buildVerificationEmail,
	buildWelcomeEmail
} from '#lib/server/email/templates.js';
import {
	DuplicateKeyError,
	type AccountProfileRepository,
	type AuthTokenKind,
	type AuthTokenRepository,
	type UserDoc,
	type UserRepository
} from '#lib/server/repositories/types.js';

const HANDLE_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_EXPIRY_MINUTES = 60;

export type AuthActionResult =
	| { readonly ok: true; readonly user: PublicUser; readonly sessionToken: string }
	| { readonly ok: false; readonly status: 400 | 401 | 409; readonly error: string };

export interface RegisterLocalOptions {
	readonly emailInput?: string;
	readonly ageConfirmed?: boolean;
	readonly termsAccepted?: boolean;
	readonly config?: ServerAuthConfig;
	readonly tokenRepo?: AuthTokenRepository;
	readonly mailer?: MailSender;
	readonly origin?: string;
}

const CONSENT_REQUIRED_ERROR =
	'Confirm you are at least 13 years old and accept the Terms & Privacy Policy.';

export function toPublicUser(doc: UserDoc): PublicUser {
	return {
		id: doc._id,
		handle: doc.handle,
		authProvider: doc.authProvider,
		hasEmail: doc.emailEncrypted !== null,
		emailVerified: Boolean(doc.emailVerified),
		...(doc.bio !== undefined ? { bio: doc.bio } : {}),
		...(doc.avatarEmblem !== undefined ? { avatarEmblem: doc.avatarEmblem } : {}),
		...(doc.accentPreset !== undefined ? { accentPreset: doc.accentPreset } : {}),
		...(doc.preferences !== undefined ? { preferences: doc.preferences } : {})
	};
}

export function validateHandle(raw: string): string | null {
	const trimmed = raw.trim();
	return HANDLE_REGEX.test(trimmed) ? trimmed : null;
}

export function validateEmailAddress(raw: string): string | null {
	const normalized = raw.trim().toLowerCase();
	if (normalized.length === 0 || normalized.length > 254) return null;
	return EMAIL_REGEX.test(normalized) ? normalized : null;
}

export function validatePasswordStrength(password: string): string | null {
	if (password.length < 8 || password.length > 128) {
		return 'Password must be between 8 and 128 characters.';
	}
	return null;
}

function deriveCandidateHandle(profile: GoogleUserProfile): string {
	const rawBase = (profile.name || profile.email.split('@')[0] || 'racer')
		.replace(/[^a-zA-Z0-9_]+/g, '_')
		.replace(/^_+|_+$/g, '');
	const clean = rawBase.length >= 3 ? rawBase.slice(0, 15) : `player_${rawBase || 'sq'}`;
	const suffix = Math.floor(1000 + Math.random() * 9000);
	return `${clean}_${suffix}`.slice(0, 20);
}

async function issueSessionForUser(
	repo: UserRepository,
	user: UserDoc
): Promise<{ readonly user: PublicUser; readonly sessionToken: string }> {
	const sessionToken = generateOpaqueToken();
	const now = new Date();
	const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
	await repo.createSession({
		_id: randomUUID(),
		tokenHash: hashSessionToken(sessionToken),
		userId: user._id,
		expiresAt,
		createdAt: now
	});
	return { user: toPublicUser(user), sessionToken };
}

export async function issueExpiringAuthToken(input: {
	readonly tokenRepo: AuthTokenRepository;
	readonly userId: string;
	readonly kind: AuthTokenKind;
	readonly targetEmailEncrypted?: string;
	readonly targetEmailHash?: string;
	readonly expiresMinutes?: number;
}): Promise<string> {
	const now = new Date();
	await input.tokenRepo.invalidateUserTokens(input.userId, input.kind, now);
	const rawToken = generateOpaqueToken();
	const expiresAt = new Date(
		now.getTime() + (input.expiresMinutes ?? TOKEN_EXPIRY_MINUTES) * 60_000
	);
	await input.tokenRepo.createToken({
		_id: randomUUID(),
		tokenHash: hashSessionToken(rawToken),
		userId: input.userId,
		kind: input.kind,
		...(input.targetEmailEncrypted ? { targetEmailEncrypted: input.targetEmailEncrypted } : {}),
		...(input.targetEmailHash ? { targetEmailHash: input.targetEmailHash } : {}),
		expiresAt,
		usedAt: null,
		createdAt: now
	});
	return rawToken;
}

async function dispatchRegistrationEmails(input: {
	readonly user: UserDoc;
	readonly normalizedEmail: string;
	readonly emailEncrypted: string;
	readonly emailHash: string;
	readonly options: RegisterLocalOptions;
}): Promise<void> {
	const { options } = input;
	if (!options.mailer || !options.origin) return;

	const welcome = buildWelcomeEmail({ handle: input.user.handle, hubUrl: `${options.origin}/` });
	void options.mailer.send({ to: input.normalizedEmail, ...welcome });

	if (!options.tokenRepo) return;
	const rawToken = await issueExpiringAuthToken({
		tokenRepo: options.tokenRepo,
		userId: input.user._id,
		kind: 'verify_email',
		targetEmailEncrypted: input.emailEncrypted,
		targetEmailHash: input.emailHash
	});
	const verifyUrl = `${options.origin}/verify-email?token=${encodeURIComponent(rawToken)}`;
	const verifyMail = buildVerificationEmail({
		handle: input.user.handle,
		verifyUrl,
		expiresMinutes: TOKEN_EXPIRY_MINUTES
	});
	void options.mailer.send({ to: input.normalizedEmail, ...verifyMail });
}

export async function registerLocalUser(
	repo: UserRepository,
	handleInput: string,
	passwordInput: string,
	options: RegisterLocalOptions = {}
): Promise<AuthActionResult> {
	if (options.ageConfirmed !== true || options.termsAccepted !== true) {
		return { ok: false, status: 400, error: CONSENT_REQUIRED_ERROR };
	}

	const handle = validateHandle(handleInput);
	if (!handle) {
		return {
			ok: false,
			status: 400,
			error: 'Handle must be 3–20 characters (letters, numbers, underscores).'
		};
	}
	const pwdError = validatePasswordStrength(passwordInput);
	if (pwdError) {
		return { ok: false, status: 400, error: pwdError };
	}

	const rawEmail = (options.emailInput ?? '').trim();
	const normalizedEmail = rawEmail.length > 0 ? validateEmailAddress(rawEmail) : null;
	if (rawEmail.length > 0 && !normalizedEmail) {
		return { ok: false, status: 400, error: 'Enter a valid email address.' };
	}

	const handleLower = handle.toLowerCase();
	if (await repo.findByHandleLower(handleLower)) {
		return { ok: false, status: 409, error: 'That handle is already taken.' };
	}

	let emailEncrypted: string | null = null;
	let emailHash: string | null = null;
	if (normalizedEmail && options.config) {
		emailHash = hmacBlindIndex(normalizedEmail, options.config.encryptionKey);
		if (await repo.findByEmailHash(emailHash)) {
			return {
				ok: false,
				status: 409,
				error: 'That email address is already linked to an account.'
			};
		}
		emailEncrypted = encryptSensitiveText(normalizedEmail, options.config.encryptionKey);
	}

	const now = new Date();
	const user: UserDoc = {
		_id: randomUUID(),
		handle,
		handleLower,
		passwordHash: await hashPassword(passwordInput),
		authProvider: 'local',
		emailEncrypted,
		emailHash,
		emailVerified: false,
		googleSubHash: null,
		ageConfirmedAt: now,
		termsAcceptedAt: now,
		createdAt: now,
		updatedAt: now
	};
	try {
		await repo.createUser(user);
	} catch (err: unknown) {
		if (err instanceof DuplicateKeyError) {
			return {
				ok: false,
				status: 409,
				error:
					err.field === 'email'
						? 'That email address is already linked to an account.'
						: 'That handle is already taken.'
			};
		}
		throw err;
	}

	const issued = await issueSessionForUser(repo, user);
	if (normalizedEmail && emailEncrypted && emailHash) {
		await dispatchRegistrationEmails({ user, normalizedEmail, emailEncrypted, emailHash, options });
	}
	return { ok: true, ...issued };
}

export async function loginLocalUser(
	repo: UserRepository,
	handleInput: string,
	passwordInput: string
): Promise<AuthActionResult> {
	const handle = validateHandle(handleInput);
	if (!handle || !passwordInput) {
		return { ok: false, status: 400, error: 'Enter both handle and password.' };
	}

	const user = await repo.findByHandleLower(handle.toLowerCase());
	if (!user || !user.passwordHash || !(await verifyPassword(passwordInput, user.passwordHash))) {
		return { ok: false, status: 401, error: 'Invalid handle or password.' };
	}

	const issued = await issueSessionForUser(repo, user);
	return { ok: true, ...issued };
}

async function pickAvailableHandle(
	repo: UserRepository,
	profile: GoogleUserProfile
): Promise<string> {
	let handle = deriveCandidateHandle(profile);
	for (let probe = 0; probe < 4; probe += 1) {
		if (!(await repo.findByHandleLower(handle.toLowerCase()))) return handle;
		handle = deriveCandidateHandle(profile);
	}
	return handle;
}

async function createGoogleUserWithRetry(input: {
	readonly repo: UserRepository;
	readonly profile: GoogleUserProfile;
	readonly googleSubHash: string;
	readonly emailHash: string;
	readonly emailEncrypted: string;
}): Promise<
	{ readonly ok: true; readonly user: UserDoc } | { readonly ok: false; readonly error: string }
> {
	for (let attempt = 0; attempt < 5; attempt += 1) {
		const handle = await pickAvailableHandle(input.repo, input.profile);
		const now = new Date();
		const created: UserDoc = {
			_id: randomUUID(),
			handle,
			handleLower: handle.toLowerCase(),
			passwordHash: null,
			authProvider: 'google',
			emailEncrypted: input.emailEncrypted,
			emailHash: input.emailHash,
			emailVerified: true,
			googleSubHash: input.googleSubHash,
			ageConfirmedAt: now,
			termsAcceptedAt: now,
			createdAt: now,
			updatedAt: now
		};
		try {
			await input.repo.createUser(created);
			return { ok: true, user: created };
		} catch (err: unknown) {
			if (!(err instanceof DuplicateKeyError)) throw err;
			if (err.field === 'googleSub') {
				const concurrent = await input.repo.findByGoogleSubHash(input.googleSubHash);
				if (concurrent) return { ok: true, user: concurrent };
			}
			if (err.field === 'email') {
				return { ok: false, error: 'That email address is already linked to another account.' };
			}
		}
	}
	return {
		ok: false,
		error: 'Unable to claim a unique handle for your Google profile. Please try again.'
	};
}

export interface GoogleAuthOptions {
	readonly consentAccepted?: boolean;
}

export async function authenticateGoogleProfile(
	repo: UserRepository,
	profile: GoogleUserProfile,
	config: ServerAuthConfig,
	options: GoogleAuthOptions = {}
): Promise<AuthActionResult> {
	if (!profile.emailVerified) {
		return { ok: false, status: 401, error: 'Google account email must be verified.' };
	}

	const googleSubHash = hmacBlindIndex(profile.sub, config.encryptionKey);
	const emailHash = hmacBlindIndex(profile.email, config.encryptionKey);
	const emailEncrypted = encryptSensitiveText(profile.email, config.encryptionKey);

	let user = await repo.findByGoogleSubHash(googleSubHash);
	if (!user) {
		const byEmail = await repo.findByEmailHash(emailHash);
		if (byEmail) {
			if (!byEmail.emailVerified) {
				return {
					ok: false,
					status: 409,
					error:
						'An unverified account with this email already exists. Verify it or sign in locally first.'
				};
			}
			await repo.linkGoogleAccount(byEmail._id, googleSubHash, emailEncrypted, emailHash);
			user = {
				...byEmail,
				googleSubHash,
				emailEncrypted,
				emailHash,
				emailVerified: true,
				updatedAt: new Date()
			};
		}
	}

	if (!user) {
		if (options.consentAccepted !== true) {
			return { ok: false, status: 400, error: CONSENT_REQUIRED_ERROR };
		}
		const created = await createGoogleUserWithRetry({
			repo,
			profile,
			googleSubHash,
			emailHash,
			emailEncrypted
		});
		if (!created.ok) {
			return { ok: false, status: 409, error: created.error };
		}
		user = created.user;
	}

	const issued = await issueSessionForUser(repo, user);
	return { ok: true, ...issued };
}

export async function resolveUserBySessionToken(
	repo: UserRepository,
	rawToken: string
): Promise<PublicUser | null> {
	const session = await repo.findValidSessionByTokenHash(hashSessionToken(rawToken), new Date());
	if (!session) return null;
	const user = await repo.findById(session.userId);
	return user ? toPublicUser(user) : null;
}

export async function revokeSessionToken(repo: UserRepository, rawToken: string): Promise<void> {
	await repo.deleteSessionByTokenHash(hashSessionToken(rawToken));
}

export async function sendVerificationForUser(input: {
	readonly userRepo: UserRepository;
	readonly tokenRepo: AuthTokenRepository;
	readonly mailer: MailSender;
	readonly config: ServerAuthConfig;
	readonly userId: string;
	readonly origin: string;
}): Promise<
	| { readonly ok: true; readonly sent: boolean }
	| { readonly ok: false; readonly status: 400 | 404; readonly error: string }
> {
	const user = await input.userRepo.findById(input.userId);
	if (!user) return { ok: false, status: 404, error: 'Account not found.' };
	if (!user.emailEncrypted || !user.emailHash) {
		return { ok: false, status: 400, error: 'Add an email address in your profile first.' };
	}
	const decryptedEmail = decryptSensitiveText(user.emailEncrypted, input.config.encryptionKey);
	if (!decryptedEmail) {
		return { ok: false, status: 400, error: 'Unable to read linked email address.' };
	}

	const rawToken = await issueExpiringAuthToken({
		tokenRepo: input.tokenRepo,
		userId: user._id,
		kind: 'verify_email',
		targetEmailEncrypted: user.emailEncrypted,
		targetEmailHash: user.emailHash
	});
	const verifyUrl = `${input.origin}/verify-email?token=${encodeURIComponent(rawToken)}`;
	const mail = buildVerificationEmail({
		handle: user.handle,
		verifyUrl,
		expiresMinutes: TOKEN_EXPIRY_MINUTES
	});
	const res = await input.mailer.send({ to: decryptedEmail, ...mail });
	return { ok: true, sent: res.sent };
}

export async function confirmEmailVerificationToken(input: {
	readonly profileRepo: AccountProfileRepository;
	readonly tokenRepo: AuthTokenRepository;
	readonly rawToken: string;
}): Promise<
	{ readonly ok: true; readonly handle: string } | { readonly ok: false; readonly error: string }
> {
	const token = input.rawToken.trim();
	if (!token) return { ok: false, error: 'Verification token is missing.' };

	const doc = await input.tokenRepo.consumeValidToken(
		hashSessionToken(token),
		'verify_email',
		new Date()
	);
	if (!doc) {
		return { ok: false, error: 'This verification link has expired or already been used.' };
	}

	const updated = await input.profileRepo.updateProfile(doc.userId, {
		emailVerified: true,
		...(doc.targetEmailEncrypted ? { emailEncrypted: doc.targetEmailEncrypted } : {}),
		...(doc.targetEmailHash ? { emailHash: doc.targetEmailHash } : {})
	});
	if (!updated) {
		return { ok: false, error: 'Account associated with this link no longer exists.' };
	}
	return { ok: true, handle: updated.handle };
}

export async function requestPasswordResetForIdentifier(input: {
	readonly userRepo: UserRepository;
	readonly tokenRepo: AuthTokenRepository;
	readonly mailer: MailSender;
	readonly config: ServerAuthConfig;
	readonly identifier: string;
	readonly origin: string;
}): Promise<{ readonly ok: true; readonly sent: boolean }> {
	const trimmed = input.identifier.trim();
	if (!trimmed) return { ok: true, sent: false };

	const normalizedEmail = validateEmailAddress(trimmed);
	const user = normalizedEmail
		? await input.userRepo.findByEmailHash(
				hmacBlindIndex(normalizedEmail, input.config.encryptionKey)
			)
		: await input.userRepo.findByHandleLower(trimmed.toLowerCase());

	if (!user || !user.emailEncrypted) {
		return { ok: true, sent: false };
	}

	const targetEmail = decryptSensitiveText(user.emailEncrypted, input.config.encryptionKey);
	if (!targetEmail) {
		return { ok: true, sent: false };
	}

	const rawToken = await issueExpiringAuthToken({
		tokenRepo: input.tokenRepo,
		userId: user._id,
		kind: 'reset_password'
	});
	const resetUrl = `${input.origin}/reset-password?token=${encodeURIComponent(rawToken)}`;
	const mail = buildPasswordResetEmail({
		handle: user.handle,
		resetUrl,
		expiresMinutes: TOKEN_EXPIRY_MINUTES
	});
	const res = await input.mailer.send({ to: targetEmail, ...mail });
	return { ok: true, sent: res.sent };
}

export async function confirmPasswordResetToken(input: {
	readonly userRepo: UserRepository;
	readonly profileRepo: AccountProfileRepository;
	readonly tokenRepo: AuthTokenRepository;
	readonly rawToken: string;
	readonly newPassword: string;
}): Promise<
	{ readonly ok: true } | { readonly ok: false; readonly status: 400; readonly error: string }
> {
	const token = input.rawToken.trim();
	if (!token) return { ok: false, status: 400, error: 'Reset token is missing.' };

	const pwdError = validatePasswordStrength(input.newPassword);
	if (pwdError) return { ok: false, status: 400, error: pwdError };

	const doc = await input.tokenRepo.consumeValidToken(
		hashSessionToken(token),
		'reset_password',
		new Date()
	);
	if (!doc) {
		return {
			ok: false,
			status: 400,
			error: 'This password reset link is invalid, expired, or has already been used.'
		};
	}

	await input.profileRepo.updatePasswordHash(doc.userId, await hashPassword(input.newPassword));
	await input.userRepo.deleteSessionsForUser?.(doc.userId);
	return { ok: true };
}
