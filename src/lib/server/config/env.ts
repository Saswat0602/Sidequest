import { randomBytes } from 'node:crypto';
import {
	AUTH_ENCRYPTION_KEY,
	AUTH_SESSION_SECRET,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	MONGODB_DB_NAME,
	MONGODB_URI,
	SMTP_FROM,
	SMTP_HOST,
	SMTP_PASS,
	SMTP_PORT,
	SMTP_USER
} from '$app/env/private';

export interface ServerSmtpConfig {
	readonly host: string;
	readonly port: number;
	readonly user: string;
	readonly pass: string;
	readonly from: string;
}

export interface ServerAuthConfig {
	readonly mongoUri: string;
	readonly mongoDbName: string;
	readonly sessionSecret: string;
	readonly encryptionKey: string;
	readonly googleClientId: string;
	readonly googleClientSecret: string;
	readonly smtp?: ServerSmtpConfig;
}

const EPHEMERAL_KEY = Symbol.for('side_quest_ephemeral_dev_secret');

function getEphemeralDevSecret(): string {
	const g = globalThis as Record<symbol, string | undefined>;
	if (!g[EPHEMERAL_KEY]) {
		g[EPHEMERAL_KEY] = randomBytes(32).toString('hex');
	}
	return g[EPHEMERAL_KEY];
}

function parseSmtpPort(raw: string | undefined): number {
	const parsed = Number.parseInt((raw ?? '').trim(), 10);
	return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 587;
}

export function getServerConfig(): ServerAuthConfig {
	const devFallback = getEphemeralDevSecret();
	const sessionSecret = (AUTH_SESSION_SECRET ?? '').trim() || devFallback;
	const encryptionKey = (AUTH_ENCRYPTION_KEY ?? '').trim() || sessionSecret;

	return {
		mongoUri: (MONGODB_URI ?? '').trim(),
		mongoDbName: (MONGODB_DB_NAME ?? '').trim() || 'side_quest',
		sessionSecret,
		encryptionKey,
		googleClientId: (GOOGLE_CLIENT_ID ?? '').trim(),
		googleClientSecret: (GOOGLE_CLIENT_SECRET ?? '').trim(),
		smtp: {
			host: (SMTP_HOST ?? '').trim(),
			port: parseSmtpPort(SMTP_PORT),
			user: (SMTP_USER ?? '').trim(),
			pass: (SMTP_PASS ?? '').trim(),
			from: (SMTP_FROM ?? '').trim()
		}
	};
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
