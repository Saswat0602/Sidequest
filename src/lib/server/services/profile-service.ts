import { randomUUID } from 'node:crypto';
import {
	DEFAULT_ACCOUNT_PREFERENCES,
	isAccentPresetId,
	isAvatarEmblemId,
	maskEmailAddress,
	parseAccountPreferences,
	type AccountProfile
} from '#lib/platform/profile/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';
import {
	decryptSensitiveText,
	encryptSensitiveText,
	generateOpaqueToken,
	hashPassword,
	hashSessionToken,
	hmacBlindIndex,
	verifyPassword
} from '#lib/server/auth/crypto.js';
import { SESSION_TTL_SECONDS } from '#lib/server/auth/session-cookie.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { MailSender } from '#lib/server/email/mailer.js';
import { buildVerificationEmail } from '#lib/server/email/templates.js';
import type {
	AccountProfileRepository,
	AuthTokenRepository,
	ProfileUpdatePatch,
	UserDoc,
	UserRepository
} from '#lib/server/repositories/types.js';
import {
	issueExpiringAuthToken,
	validateEmailAddress,
	validateHandle,
	validatePasswordStrength
} from '#lib/server/services/auth-service.js';

export function buildAccountProfile(doc: UserDoc, config: ServerAuthConfig): AccountProfile {
	let maskedEmail: string | null = null;
	if (doc.emailEncrypted) {
		const plain = decryptSensitiveText(doc.emailEncrypted, config.encryptionKey);
		if (plain) maskedEmail = maskEmailAddress(plain);
	}

	return {
		id: doc._id,
		handle: doc.handle,
		authProvider: doc.authProvider,
		hasEmail: doc.emailEncrypted !== null,
		emailVerified: Boolean(doc.emailVerified),
		maskedEmail,
		bio: doc.bio ?? '',
		avatarEmblem: doc.avatarEmblem ?? 'apex',
		accentPreset: doc.accentPreset ?? 'crimson',
		preferences: doc.preferences ?? DEFAULT_ACCOUNT_PREFERENCES,
		createdAt: doc.createdAt.toISOString()
	};
}

export async function loadAccountProfile(
	userRepo: UserRepository,
	userId: string,
	config: ServerAuthConfig
): Promise<AccountProfile | null> {
	const doc = await userRepo.findById(userId);
	return doc ? buildAccountProfile(doc, config) : null;
}

export async function updateAccountProfileDetails(input: {
	readonly userRepo: UserRepository;
	readonly profileRepo: AccountProfileRepository;
	readonly tokenRepo: AuthTokenRepository;
	readonly mailer: MailSender;
	readonly config: ServerAuthConfig;
	readonly userId: string;
	readonly origin: string;
	readonly body: Record<string, unknown>;
}): Promise<
	| {
			readonly ok: true;
			readonly profile: AccountProfile;
			readonly verificationSent: boolean;
			readonly handleChanged: boolean;
	  }
	| { readonly ok: false; readonly status: 400 | 404 | 409; readonly error: string }
> {
	const existing = await input.userRepo.findById(input.userId);
	if (!existing) return { ok: false, status: 404, error: 'Account not found.' };

	const mutablePatch: {
		handle?: string;
		handleLower?: string;
		bio?: string;
		avatarEmblem?: AccountProfile['avatarEmblem'];
		accentPreset?: AccountProfile['accentPreset'];
		preferences?: AccountProfile['preferences'];
		emailEncrypted?: string | null;
		emailHash?: string | null;
		emailVerified?: boolean;
	} = {};

	let handleChanged = false;
	if (typeof input.body.handle === 'string') {
		const validHandle = validateHandle(input.body.handle);
		if (!validHandle) {
			return {
				ok: false,
				status: 400,
				error: 'Handle must be 3–20 characters (letters, numbers, underscores).'
			};
		}
		if (validHandle !== existing.handle) {
			const lower = validHandle.toLowerCase();
			const ownerCheck = await input.userRepo.findByHandleLower(lower);
			if (ownerCheck && ownerCheck._id !== existing._id) {
				return { ok: false, status: 409, error: 'That handle is already taken.' };
			}
			mutablePatch.handle = validHandle;
			mutablePatch.handleLower = lower;
			handleChanged = validHandle !== existing.handle;
		}
	}

	if (typeof input.body.bio === 'string') {
		const cleaned = input.body.bio.replace(/[\r\n]+/g, ' ').trim();
		if (cleaned.length > 160) {
			return { ok: false, status: 400, error: 'Bio must be 160 characters or fewer.' };
		}
		mutablePatch.bio = cleaned;
	}

	if (input.body.avatarEmblem !== undefined) {
		if (!isAvatarEmblemId(input.body.avatarEmblem)) {
			return { ok: false, status: 400, error: 'Invalid avatar emblem selection.' };
		}
		mutablePatch.avatarEmblem = input.body.avatarEmblem;
	}

	if (input.body.accentPreset !== undefined) {
		if (!isAccentPresetId(input.body.accentPreset)) {
			return { ok: false, status: 400, error: 'Invalid accent preset selection.' };
		}
		mutablePatch.accentPreset = input.body.accentPreset;
	}

	if (isPlainRecord(input.body.preferences)) {
		mutablePatch.preferences = parseAccountPreferences(
			input.body.preferences,
			existing.preferences ?? DEFAULT_ACCOUNT_PREFERENCES
		);
	}

	let newEmailToVerify: string | null = null;
	if (typeof input.body.email === 'string') {
		const trimmedEmail = input.body.email.trim();
		if (trimmedEmail.length > 0) {
			const normalized = validateEmailAddress(trimmedEmail);
			if (!normalized) {
				return { ok: false, status: 400, error: 'Enter a valid email address.' };
			}
			const nextHash = hmacBlindIndex(normalized, input.config.encryptionKey);
			if (nextHash !== existing.emailHash) {
				const colliding = await input.userRepo.findByEmailHash(nextHash);
				if (colliding && colliding._id !== existing._id) {
					return {
						ok: false,
						status: 409,
						error: 'That email address is already linked to another account.'
					};
				}
				mutablePatch.emailEncrypted = encryptSensitiveText(normalized, input.config.encryptionKey);
				mutablePatch.emailHash = nextHash;
				mutablePatch.emailVerified = false;
				newEmailToVerify = normalized;
			}
		}
	}

	const patch: ProfileUpdatePatch = mutablePatch;
	const updated = await input.profileRepo.updateProfile(existing._id, patch);
	if (!updated) {
		return { ok: false, status: 404, error: 'Account not found.' };
	}

	if (handleChanged) {
		await input.profileRepo.cascadeHandleUpdate(existing._id, updated.handle);
	}

	let verificationSent = false;
	if (newEmailToVerify && mutablePatch.emailEncrypted && mutablePatch.emailHash) {
		const rawToken = await issueExpiringAuthToken({
			tokenRepo: input.tokenRepo,
			userId: updated._id,
			kind: 'verify_email',
			targetEmailEncrypted: mutablePatch.emailEncrypted,
			targetEmailHash: mutablePatch.emailHash
		});
		const verifyUrl = `${input.origin}/verify-email?token=${encodeURIComponent(rawToken)}`;
		const verifyMail = buildVerificationEmail({
			handle: updated.handle,
			verifyUrl,
			expiresMinutes: 60
		});
		const sentRes = await input.mailer.send({ to: newEmailToVerify, ...verifyMail });
		verificationSent = sentRes.sent;
	}

	return {
		ok: true,
		profile: buildAccountProfile(updated, input.config),
		verificationSent,
		handleChanged
	};
}

export async function updateAccountPassword(input: {
	readonly userRepo: UserRepository;
	readonly profileRepo: AccountProfileRepository;
	readonly userId: string;
	readonly currentPassword: string;
	readonly newPassword: string;
}): Promise<
	| { readonly ok: true; readonly sessionToken: string }
	| { readonly ok: false; readonly status: 400 | 401 | 404; readonly error: string }
> {
	const user = await input.userRepo.findById(input.userId);
	if (!user) return { ok: false, status: 404, error: 'Account not found.' };

	if (user.passwordHash && !(await verifyPassword(input.currentPassword, user.passwordHash))) {
		return { ok: false, status: 401, error: 'Current password is incorrect.' };
	}

	const pwdError = validatePasswordStrength(input.newPassword);
	if (pwdError) return { ok: false, status: 400, error: pwdError };

	await input.profileRepo.updatePasswordHash(user._id, await hashPassword(input.newPassword));
	await input.userRepo.deleteSessionsForUser?.(user._id);

	const sessionToken = generateOpaqueToken();
	const now = new Date();
	await input.userRepo.createSession({
		_id: randomUUID(),
		tokenHash: hashSessionToken(sessionToken),
		userId: user._id,
		expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
		createdAt: now
	});
	return { ok: true, sessionToken };
}

export interface ExportedAccountArchive {
	readonly exportedAt: string;
	readonly account: {
		readonly id: string;
		readonly handle: string;
		readonly authProvider: 'local' | 'google';
		readonly email: string | null;
		readonly emailVerified: boolean;
		readonly bio: string;
		readonly avatarEmblem: string;
		readonly accentPreset: string;
		readonly preferences: AccountProfile['preferences'];
		readonly createdAt: string;
		readonly updatedAt: string;
	};
	readonly globalRanking: {
		readonly arcadePoints: number;
		readonly goldMedals: number;
		readonly silverMedals: number;
		readonly bronzeMedals: number;
		readonly raceWins: number;
		readonly gamesPlayed: number;
	} | null;
	readonly gameStates: ReadonlyArray<{
		readonly gameSlug: string;
		readonly schemaVersion: number;
		readonly resumeSummary: string;
		readonly updatedAt: string;
		readonly state: Readonly<Record<string, unknown>>;
	}>;
	readonly gameScores: ReadonlyArray<{
		readonly gameSlug: string;
		readonly boardKey: string;
		readonly direction: 'asc' | 'desc';
		readonly value: number;
		readonly formattedValue: string;
		readonly pointsEarned: number;
		readonly meta: Readonly<Record<string, string | number | boolean>>;
		readonly updatedAt: string;
	}>;
	readonly scoreReceipts: ReadonlyArray<{
		readonly gameSlug: string;
		readonly boardKey: string;
		readonly submissionId: string;
		readonly isNewBest: boolean;
		readonly acceptedAt: string;
		readonly dailyBucketKey: string;
		readonly weeklyBucketKey: string;
	}>;
	readonly progressWrites: ReadonlyArray<{
		readonly gameSlug: string;
		readonly streamId: string;
		readonly sequence: number;
		readonly counters: Readonly<Record<string, number>>;
	}>;
	readonly supportTickets: ReadonlyArray<{
		readonly id: string;
		readonly category: string;
		readonly subject: string;
		readonly replyEmail: string | null;
		readonly message: string;
		readonly createdAt: string;
	}>;
}

export async function exportUserAccountData(input: {
	readonly profileRepo: AccountProfileRepository;
	readonly config: ServerAuthConfig;
	readonly userId: string;
}): Promise<ExportedAccountArchive | null> {
	const raw = await input.profileRepo.exportAccountData?.(input.userId);
	if (!raw) return null;

	const {
		user,
		globalRanking,
		gameStates,
		gameScores,
		scoreReceipts,
		progressWrites,
		supportTickets
	} = raw;
	const email = user.emailEncrypted
		? decryptSensitiveText(user.emailEncrypted, input.config.encryptionKey)
		: null;

	return {
		exportedAt: new Date().toISOString(),
		account: {
			id: user._id,
			handle: user.handle,
			authProvider: user.authProvider,
			email,
			emailVerified: Boolean(user.emailVerified),
			bio: user.bio ?? '',
			avatarEmblem: user.avatarEmblem ?? 'apex',
			accentPreset: user.accentPreset ?? 'crimson',
			preferences: user.preferences ?? DEFAULT_ACCOUNT_PREFERENCES,
			createdAt: user.createdAt.toISOString(),
			updatedAt: user.updatedAt.toISOString()
		},
		globalRanking: globalRanking
			? {
					arcadePoints: globalRanking.arcadePoints,
					goldMedals: globalRanking.goldMedals,
					silverMedals: globalRanking.silverMedals,
					bronzeMedals: globalRanking.bronzeMedals,
					raceWins: globalRanking.raceWins,
					gamesPlayed: globalRanking.gamesPlayed ?? 0
				}
			: null,
		gameStates: gameStates.map((st) => ({
			gameSlug: st.gameSlug,
			schemaVersion: st.schemaVersion,
			resumeSummary: st.resumeSummary,
			updatedAt: st.updatedAt.toISOString(),
			state: st.state
		})),
		gameScores: gameScores.map((sc) => ({
			gameSlug: sc.gameSlug,
			boardKey: sc.boardKey,
			direction: sc.direction,
			value: sc.value,
			formattedValue: sc.formattedValue,
			pointsEarned: sc.pointsEarned,
			meta: sc.meta,
			updatedAt: sc.updatedAt.toISOString()
		})),
		scoreReceipts: scoreReceipts.map((receipt) => ({
			gameSlug: receipt.gameSlug,
			boardKey: receipt.boardKey,
			submissionId: receipt.submissionId,
			isNewBest: receipt.isNewBest,
			acceptedAt: receipt.acceptedAt.toISOString(),
			dailyBucketKey: receipt.dailyBucketKey,
			weeklyBucketKey: receipt.weeklyBucketKey
		})),
		progressWrites: (progressWrites ?? []).map(({ gameSlug, streamId, sequence, counters }) => ({
			gameSlug,
			streamId,
			sequence,
			counters
		})),
		supportTickets: supportTickets.map((t) => ({
			id: t._id,
			category: t.category,
			subject: t.subject,
			replyEmail: decryptSensitiveText(t.replyEmailEncrypted, input.config.encryptionKey),
			message: t.message,
			createdAt: t.createdAt.toISOString()
		}))
	};
}

export async function deleteUserAccount(input: {
	readonly userRepo: UserRepository;
	readonly profileRepo: AccountProfileRepository;
	readonly userId: string;
	readonly confirmHandle?: string;
}): Promise<
	| { readonly ok: true; readonly deleted: boolean }
	| { readonly ok: false; readonly status: 400 | 404 | 503; readonly error: string }
> {
	const user = await input.userRepo.findById(input.userId);
	if (!user) return { ok: false, status: 404, error: 'Account not found.' };

	if (input.confirmHandle !== undefined) {
		const trimmed = input.confirmHandle.trim().toLowerCase();
		if (!trimmed || trimmed !== user.handleLower) {
			return {
				ok: false,
				status: 400,
				error: 'Enter your exact player handle to confirm account deletion.'
			};
		}
	}

	if (!input.profileRepo.deleteAccountCascade) {
		return { ok: false, status: 503, error: 'Account deletion is temporarily unavailable.' };
	}
	const deleted = await input.profileRepo.deleteAccountCascade(user._id, user.emailHash);
	return { ok: true, deleted };
}
