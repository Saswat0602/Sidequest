import { randomBytes } from 'node:crypto';
import {
	AUTH_ENCRYPTION_KEY,
	AUTH_SESSION_SECRET,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	MONGODB_DB_NAME,
	MONGODB_URI
} from '$app/env/private';

export interface ServerAuthConfig {
	readonly mongoUri: string;
	readonly mongoDbName: string;
	readonly sessionSecret: string;
	readonly encryptionKey: string;
	readonly googleClientId: string;
	readonly googleClientSecret: string;
}

const EPHEMERAL_KEY = Symbol.for('side_quest_ephemeral_dev_secret');

function getEphemeralDevSecret(): string {
	const g = globalThis as Record<symbol, string | undefined>;
	if (!g[EPHEMERAL_KEY]) {
		g[EPHEMERAL_KEY] = randomBytes(32).toString('hex');
	}
	return g[EPHEMERAL_KEY];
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
		googleClientSecret: (GOOGLE_CLIENT_SECRET ?? '').trim()
	};
}

export function isMongoConfigured(config: ServerAuthConfig = getServerConfig()): boolean {
	return config.mongoUri.length > 0;
}

export function isGoogleOAuthConfigured(config: ServerAuthConfig = getServerConfig()): boolean {
	return config.googleClientId.length > 0 && config.googleClientSecret.length > 0;
}
