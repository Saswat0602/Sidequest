import { randomUUID } from 'node:crypto';
import {
	decryptSensitiveText,
	generateOpaqueToken,
	hashPassword,
	hashSessionToken,
	hmacBlindIndex
} from '#lib/server/auth/crypto.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { MailSender } from '#lib/server/email/mailer.js';
import { buildPasswordResetEmail, buildVerificationEmail } from '#lib/server/email/templates.js';
import type {
	AccountProfileRepository,
	AuthTokenKind,
	AuthTokenRepository,
	UserRepository
} from '#lib/server/repositories/types.js';

const HANDLE_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TOKEN_EXPIRY_MINUTES = 60;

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
