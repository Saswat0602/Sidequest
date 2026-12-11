import { randomBytes } from 'node:crypto';
import {
	APP_ORIGIN,
	APP_VERSION,
	AUTH_ENCRYPTION_KEY,
	AUTH_SESSION_SECRET,
	DISABLED_GAMES,
	ENABLE_RUNTIME_INDEX_SYNC,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	LEGAL_CONTACT_EMAIL,
	LEGAL_GOVERNING_LAW,
	LEGAL_OPERATOR_NAME,
	MONGODB_DB_NAME,
	MONGODB_URI,
	NODE_ENV,
	SENTRY_DSN,
	SMTP_FROM,
	SMTP_HOST,
	SMTP_PASS,
	SMTP_PORT,
	SMTP_USER,
	TURNSTILE_SECRET_KEY,
	VERCEL,
	VERCEL_ENV
} from '$app/env/private';

export interface ServerSmtpConfig {
	readonly host: string;
	readonly port: number;
	readonly user: string;
	readonly pass: string;
	readonly from: string;
}

export interface ServerLegalConfig {
	readonly operatorName: string;
	readonly contactEmail: string;
	readonly governingLaw: string;
}

export interface ServerAuthConfig {
	readonly mongoUri: string;
	readonly mongoDbName: string;
	readonly sessionSecret: string;
	readonly encryptionKey: string;
	readonly googleClientId: string;
	readonly googleClientSecret: string;
	readonly appOrigin?: string;
	readonly turnstileSecretKey?: string;
	readonly sentryDsn?: string;
	readonly appVersion?: string;
	readonly disabledGames?: readonly string[];
	readonly smtp?: ServerSmtpConfig;
	readonly legal?: ServerLegalConfig;
}

export interface RawServerEnv {
	readonly nodeEnv?: string;
	readonly vercel?: string;
	readonly vercelEnv?: string;
	readonly appOrigin?: string;
	readonly mongoUri?: string;
	readonly mongoDbName?: string;
	readonly authSessionSecret?: string;
	readonly authEncryptionKey?: string;
	readonly googleClientId?: string;
	readonly googleClientSecret?: string;
	readonly turnstileSecretKey?: string;
	readonly smtpHost?: string;
	readonly smtpPort?: string;
	readonly smtpUser?: string;
	readonly smtpPass?: string;
	readonly smtpFrom?: string;
	readonly legalOperatorName?: string;
	readonly legalContactEmail?: string;
	readonly legalGoverningLaw?: string;
	readonly sentryDsn?: string;
	readonly appVersion?: string;
	readonly disabledGames?: string;
}

export const MIN_SECRET_LENGTH = 32;

const EPHEMERAL_SESSION_KEY = Symbol.for('side_quest_ephemeral_dev_session_secret');
const EPHEMERAL_ENCRYPTION_KEY = Symbol.for('side_quest_ephemeral_dev_encryption_key');

const PLACEHOLDER_SECRETS = new Set([
	'replace-with-32-plus-char-random-secret',
	'replace-with-32-plus-char-encryption-secret',
	'changeme',
	'secret'
]);

function trimEnv(value: string | undefined): string {
	return (value ?? '').trim();
}

function getOrCreateEphemeralSecret(sym: symbol): string {
	const g = globalThis as Record<symbol, string | undefined>;
	if (!g[sym]) {
		g[sym] = randomBytes(32).toString('hex');
	}
	return g[sym];
}

function parseSmtpPort(raw: string | undefined): number {
	const parsed = Number.parseInt(trimEnv(raw), 10);
	return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 587;
}

function isPlaceholderSecret(value: string): boolean {
	const normalized = value.toLowerCase();
	return PLACEHOLDER_SECRETS.has(normalized) || normalized.startsWith('replace-with-');
}

function isProductionRuntime(raw: RawServerEnv): boolean {
	const nodeEnv = trimEnv(raw.nodeEnv).toLowerCase();
	const vercel = trimEnv(raw.vercel);
	const vercelEnv = trimEnv(raw.vercelEnv).toLowerCase();
	return (
		nodeEnv === 'production' ||
		vercel === '1' ||
		vercelEnv === 'production' ||
		vercelEnv === 'preview'
	);
}

function validateProductionSecret(name: string, value: string): string {
	if (!value) {
		throw new Error(`Missing required production environment variable: ${name}.`);
	}
	if (isPlaceholderSecret(value)) {
		throw new Error(
			`Production environment variable ${name} must not use an example placeholder value.`
		);
	}
	if (value.length < MIN_SECRET_LENGTH) {
		throw new Error(
			`Production environment variable ${name} must be at least ${MIN_SECRET_LENGTH} characters.`
		);
	}
	return value;
}

function resolveSecrets(raw: RawServerEnv): {
	readonly sessionSecret: string;
	readonly encryptionKey: string;
} {
	const rawSession = trimEnv(raw.authSessionSecret);
	const rawEncryption = trimEnv(raw.authEncryptionKey);

	if (rawSession && isPlaceholderSecret(rawSession)) {
		throw new Error('AUTH_SESSION_SECRET must not use an example placeholder value.');
	}
	if (rawEncryption && isPlaceholderSecret(rawEncryption)) {
		throw new Error('AUTH_ENCRYPTION_KEY must not use an example placeholder value.');
	}

	if (isProductionRuntime(raw)) {
		const sessionSecret = validateProductionSecret('AUTH_SESSION_SECRET', rawSession);
		const encryptionKey = validateProductionSecret('AUTH_ENCRYPTION_KEY', rawEncryption);
		if (encryptionKey === sessionSecret) {
			throw new Error('AUTH_ENCRYPTION_KEY must differ from AUTH_SESSION_SECRET in production.');
		}
		return { sessionSecret, encryptionKey };
	}

	const sessionSecret = rawSession || getOrCreateEphemeralSecret(EPHEMERAL_SESSION_KEY);
	const encryptionKey = rawEncryption || getOrCreateEphemeralSecret(EPHEMERAL_ENCRYPTION_KEY);
	return { sessionSecret, encryptionKey };
}

function parseDisabledGamesList(raw: string | undefined): readonly string[] {
	return Array.from(
		new Set(
			trimEnv(raw)
				.split(',')
				.map((slug) => slug.trim().toLowerCase())
				.filter(Boolean)
		)
	);
}

/**
 * Resolves and validates server runtime configuration from raw environment values.
 * Fails closed in production deployments when session or encryption keys are missing or weak.
 */
export function resolveServerConfig(raw: RawServerEnv): ServerAuthConfig {
	const { sessionSecret, encryptionKey } = resolveSecrets(raw);

	return {
		mongoUri: trimEnv(raw.mongoUri),
		mongoDbName: trimEnv(raw.mongoDbName) || 'side_quest',
		sessionSecret,
		encryptionKey,
		googleClientId: trimEnv(raw.googleClientId),
		googleClientSecret: trimEnv(raw.googleClientSecret),
		appOrigin: trimEnv(raw.appOrigin),
		turnstileSecretKey: trimEnv(raw.turnstileSecretKey),
		sentryDsn: trimEnv(raw.sentryDsn),
		appVersion: trimEnv(raw.appVersion) || '0.0.1',
		disabledGames: parseDisabledGamesList(raw.disabledGames),
		smtp: {
			host: trimEnv(raw.smtpHost),
			port: parseSmtpPort(raw.smtpPort),
			user: trimEnv(raw.smtpUser),
			pass: trimEnv(raw.smtpPass),
			from: trimEnv(raw.smtpFrom)
		},
		legal: {
			operatorName: trimEnv(raw.legalOperatorName) || 'Side Quest',
			contactEmail: trimEnv(raw.legalContactEmail),
			governingLaw:
				trimEnv(raw.legalGoverningLaw) || 'United States (jurisdiction of platform operator)'
		}
	};
}

export function getServerConfig(): ServerAuthConfig {
	return resolveServerConfig({
		nodeEnv: NODE_ENV,
		vercel: VERCEL,
		vercelEnv: VERCEL_ENV,
		appOrigin: APP_ORIGIN,
		mongoUri: MONGODB_URI,
		mongoDbName: MONGODB_DB_NAME,
		authSessionSecret: AUTH_SESSION_SECRET,
		authEncryptionKey: AUTH_ENCRYPTION_KEY,
		googleClientId: GOOGLE_CLIENT_ID,
		googleClientSecret: GOOGLE_CLIENT_SECRET,
		turnstileSecretKey: TURNSTILE_SECRET_KEY,
		smtpHost: SMTP_HOST,
		smtpPort: SMTP_PORT,
		smtpUser: SMTP_USER,
		smtpPass: SMTP_PASS,
		smtpFrom: SMTP_FROM,
		legalOperatorName: LEGAL_OPERATOR_NAME,
		legalContactEmail: LEGAL_CONTACT_EMAIL,
		legalGoverningLaw: LEGAL_GOVERNING_LAW,
		sentryDsn: SENTRY_DSN,
		appVersion: APP_VERSION,
		disabledGames: DISABLED_GAMES
	});
}

export function getLegalConfig(config: ServerAuthConfig = getServerConfig()): ServerLegalConfig {
	return {
		operatorName: config.legal?.operatorName || 'Side Quest',
		contactEmail: config.legal?.contactEmail ?? '',
		governingLaw: config.legal?.governingLaw || 'United States (jurisdiction of platform operator)'
	};
}

export function isRuntimeIndexSyncEnabled(): boolean {
	if (
		isProductionRuntime({
			nodeEnv: NODE_ENV,
			vercel: VERCEL,
			vercelEnv: VERCEL_ENV
		})
	) {
		return false;
	}
	return trimEnv(ENABLE_RUNTIME_INDEX_SYNC).toLowerCase() === 'true';
}

export function isMongoConfigured(config: ServerAuthConfig = getServerConfig()): boolean {
	return config.mongoUri.length > 0;
}

export function isGoogleOAuthConfigured(config: ServerAuthConfig = getServerConfig()): boolean {
	return config.googleClientId.length > 0 && config.googleClientSecret.length > 0;
}

export function isSmtpConfigured(config: ServerAuthConfig = getServerConfig()): boolean {
	return Boolean(
		config.smtp &&
		config.smtp.host.length > 0 &&
		config.smtp.user.length > 0 &&
		config.smtp.pass.length > 0 &&
		config.smtp.from.length > 0
	);
}

/**
 * Resolves the canonical origin for outbound verification and password-reset emails
 * against the configured `APP_ORIGIN` allowlist to guard against Host-header poisoning.
 */
export function resolveTrustedAppOrigin(config: ServerAuthConfig, requestOrigin: string): string {
	const allowed = (config.appOrigin ?? '')
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean)
		.flatMap((entry) => {
			try {
				const parsed = new URL(entry);
				return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? [parsed.origin] : [];
			} catch {
				return [];
			}
		});

	let normalizedRequest: string;
	try {
		normalizedRequest = new URL(requestOrigin).origin;
	} catch {
		normalizedRequest = '';
	}

	if (allowed.length > 0) {
		return allowed.includes(normalizedRequest) ? normalizedRequest : allowed[0];
	}
	return normalizedRequest;
}
