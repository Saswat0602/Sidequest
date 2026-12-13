import { randomUUID } from 'node:crypto';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import {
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
import { buildVerificationEmail, buildWelcomeEmail } from '#lib/server/email/templates.js';
import {
	DuplicateKeyError,
	type AuthTokenRepository,
	type UserDoc,
	type UserRepository
} from '#lib/server/repositories/types.js';
import {
	confirmEmailVerificationToken,
	confirmPasswordResetToken,
	issueExpiringAuthToken,
	requestPasswordResetForIdentifier,
	sendVerificationForUser,
	TOKEN_EXPIRY_MINUTES,
	validateEmailAddress,
	validateHandle,
	validatePasswordStrength
} from '#lib/server/services/auth-recovery-service.js';

export {
	confirmEmailVerificationToken,
	confirmPasswordResetToken,
	issueExpiringAuthToken,
	requestPasswordResetForIdentifier,
	sendVerificationForUser,
	validateEmailAddress,
	validateHandle,
	validatePasswordStrength
};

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
