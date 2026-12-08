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
import type { UserDoc, UserRepository } from '#lib/server/repositories/types.js';

const HANDLE_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

export type AuthActionResult =
	| { readonly ok: true; readonly user: PublicUser; readonly sessionToken: string }
	| { readonly ok: false; readonly status: 400 | 401 | 409; readonly error: string };

export function toPublicUser(doc: UserDoc): PublicUser {
	return {
		id: doc._id,
		handle: doc.handle,
		authProvider: doc.authProvider,
		hasEmail: doc.emailEncrypted !== null
	};
}

export function validateHandle(raw: string): string | null {
	const trimmed = raw.trim();
	return HANDLE_REGEX.test(trimmed) ? trimmed : null;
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

export async function registerLocalUser(
	repo: UserRepository,
	handleInput: string,
	passwordInput: string
): Promise<AuthActionResult> {
	const handle = validateHandle(handleInput);
	if (!handle) {
		return {
			ok: false,
			status: 400,
			error: 'Handle must be 3–20 characters (letters, numbers, underscores).'
		};
	}
	if (passwordInput.length < 8 || passwordInput.length > 128) {
		return {
			ok: false,
			status: 400,
			error: 'Password must be between 8 and 128 characters.'
		};
	}

	const handleLower = handle.toLowerCase();
	const existing = await repo.findByHandleLower(handleLower);
	if (existing) {
		return { ok: false, status: 409, error: 'That handle is already taken.' };
	}

	const now = new Date();
	const user: UserDoc = {
		_id: randomUUID(),
		handle,
		handleLower,
		passwordHash: hashPassword(passwordInput),
		authProvider: 'local',
		emailEncrypted: null,
		emailHash: null,
		googleSubHash: null,
		createdAt: now,
		updatedAt: now
	};
	await repo.createUser(user);
	const issued = await issueSessionForUser(repo, user);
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
	if (!user || !user.passwordHash || !verifyPassword(passwordInput, user.passwordHash)) {
		return { ok: false, status: 401, error: 'Invalid handle or password.' };
	}

	const issued = await issueSessionForUser(repo, user);
	return { ok: true, ...issued };
}

export async function authenticateGoogleProfile(
	repo: UserRepository,
	profile: GoogleUserProfile,
	config: ServerAuthConfig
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
			await repo.linkGoogleAccount(byEmail._id, googleSubHash, emailEncrypted, emailHash);
			user = { ...byEmail, googleSubHash, emailEncrypted, emailHash, updatedAt: new Date() };
		}
	}

	if (!user) {
		let handle = deriveCandidateHandle(profile);
		for (let attempt = 0; attempt < 4; attempt += 1) {
			const taken = await repo.findByHandleLower(handle.toLowerCase());
			if (!taken) break;
			handle = deriveCandidateHandle(profile);
		}
		const now = new Date();
		const created: UserDoc = {
			_id: randomUUID(),
			handle,
			handleLower: handle.toLowerCase(),
			passwordHash: null,
			authProvider: 'google',
			emailEncrypted,
			emailHash,
			googleSubHash,
			createdAt: now,
			updatedAt: now
		};
		await repo.createUser(created);
		user = created;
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
