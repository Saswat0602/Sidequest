import { defineEnvVars } from '@sveltejs/kit/env';

const optionalEnv = (value: string | undefined): string => (value ?? '').trim();

export const variables = defineEnvVars({
	NODE_ENV: { schema: optionalEnv },
	VERCEL: { schema: optionalEnv },
	VERCEL_ENV: { schema: optionalEnv },
	ENABLE_RUNTIME_INDEX_SYNC: { schema: optionalEnv },
	APP_ORIGIN: { schema: optionalEnv },
	MONGODB_URI: { schema: optionalEnv },
	MONGODB_DB_NAME: { schema: optionalEnv },
	AUTH_SESSION_SECRET: { schema: optionalEnv },
	AUTH_ENCRYPTION_KEY: { schema: optionalEnv },
	GOOGLE_CLIENT_ID: { schema: optionalEnv },
	GOOGLE_CLIENT_SECRET: { schema: optionalEnv },
	SMTP_HOST: { schema: optionalEnv },
	SMTP_PORT: { schema: optionalEnv },
	SMTP_USER: { schema: optionalEnv },
	SMTP_PASS: { schema: optionalEnv },
	SMTP_FROM: { schema: optionalEnv },
	TURNSTILE_SECRET_KEY: { schema: optionalEnv },
	LEGAL_OPERATOR_NAME: { schema: optionalEnv },
	LEGAL_CONTACT_EMAIL: { schema: optionalEnv },
	LEGAL_GOVERNING_LAW: { schema: optionalEnv },
	SENTRY_DSN: { schema: optionalEnv },
	APP_VERSION: { schema: optionalEnv },
	DISABLED_GAMES: { schema: optionalEnv },
	CRON_SECRET: { schema: optionalEnv }
});
