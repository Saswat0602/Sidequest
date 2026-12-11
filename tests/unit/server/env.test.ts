import { describe, expect, it, vi } from 'vitest';

const VALID_SESSION_SECRET = 's'.repeat(32);
const VALID_ENCRYPTION_KEY = 'e'.repeat(32);

interface MockEnvValues {
	NODE_ENV: string;
	VERCEL: string;
	VERCEL_ENV: string;
	ENABLE_RUNTIME_INDEX_SYNC: string;
	APP_ORIGIN: string;
	MONGODB_URI: string;
	MONGODB_DB_NAME: string;
	AUTH_SESSION_SECRET: string;
	AUTH_ENCRYPTION_KEY: string;
	GOOGLE_CLIENT_ID: string;
	GOOGLE_CLIENT_SECRET: string;
	TURNSTILE_SECRET_KEY: string;
	SMTP_HOST: string;
	SMTP_PORT: string;
	SMTP_USER: string;
	SMTP_PASS: string;
	SMTP_FROM: string;
	LEGAL_OPERATOR_NAME: string;
	LEGAL_CONTACT_EMAIL: string;
	LEGAL_GOVERNING_LAW: string;
	SENTRY_DSN: string;
	APP_VERSION: string;
	DISABLED_GAMES: string;
}

const mockEnv: MockEnvValues = {
	NODE_ENV: 'development',
	VERCEL: '',
	VERCEL_ENV: '',
	ENABLE_RUNTIME_INDEX_SYNC: '',
	APP_ORIGIN: '',
	MONGODB_URI: '',
	MONGODB_DB_NAME: 'side_quest',
	AUTH_SESSION_SECRET: '',
	AUTH_ENCRYPTION_KEY: '',
	GOOGLE_CLIENT_ID: '',
	GOOGLE_CLIENT_SECRET: '',
	TURNSTILE_SECRET_KEY: '',
	SMTP_HOST: '',
	SMTP_PORT: '587',
	SMTP_USER: '',
	SMTP_PASS: '',
	SMTP_FROM: '',
	LEGAL_OPERATOR_NAME: '',
	LEGAL_CONTACT_EMAIL: '',
	LEGAL_GOVERNING_LAW: '',
	SENTRY_DSN: '',
	APP_VERSION: '',
	DISABLED_GAMES: ''
};

vi.mock('$app/env/private', () => mockEnv);

async function loadEnvModule() {
	vi.resetModules();
	return import('#lib/server/config/env.js');
}

describe('server config fail-closed secret validation', () => {
	it('provides distinct ephemeral secrets only outside production', async () => {
		mockEnv.NODE_ENV = 'development';
		mockEnv.VERCEL = '';
		mockEnv.VERCEL_ENV = '';
		mockEnv.AUTH_SESSION_SECRET = '';
		mockEnv.AUTH_ENCRYPTION_KEY = '';

		const mod = await loadEnvModule();
		const config = mod.getServerConfig();

		expect(config.sessionSecret.length).toBeGreaterThanOrEqual(64);
		expect(config.encryptionKey.length).toBeGreaterThanOrEqual(64);
		expect(config.encryptionKey).not.toBe(config.sessionSecret);
	});

	it('throws in NODE_ENV=production when session secret is missing', async () => {
		mockEnv.NODE_ENV = 'production';
		mockEnv.VERCEL = '';
		mockEnv.VERCEL_ENV = '';
		mockEnv.AUTH_SESSION_SECRET = '';
		mockEnv.AUTH_ENCRYPTION_KEY = VALID_ENCRYPTION_KEY;

		const mod = await loadEnvModule();
		expect(() => mod.getServerConfig()).toThrow(/AUTH_SESSION_SECRET/);
	});

	it('throws on Vercel preview/prod when encryption key is missing or too short', async () => {
		mockEnv.NODE_ENV = 'development';
		mockEnv.VERCEL = '1';
		mockEnv.VERCEL_ENV = 'preview';
		mockEnv.AUTH_SESSION_SECRET = VALID_SESSION_SECRET;
		mockEnv.AUTH_ENCRYPTION_KEY = 'short-key';

		const mod = await loadEnvModule();
		expect(() => mod.getServerConfig()).toThrow(/AUTH_ENCRYPTION_KEY/);
	});

	it('throws in production when encryption key equals session secret', async () => {
		mockEnv.NODE_ENV = 'production';
		mockEnv.VERCEL = '';
		mockEnv.VERCEL_ENV = 'production';
		mockEnv.AUTH_SESSION_SECRET = VALID_SESSION_SECRET;
		mockEnv.AUTH_ENCRYPTION_KEY = VALID_SESSION_SECRET;

		const mod = await loadEnvModule();
		expect(() => mod.getServerConfig()).toThrow(/differ/);
	});

	it('rejects .env.example placeholder strings in any environment', async () => {
		const mod = await loadEnvModule();

		expect(() =>
			mod.resolveServerConfig({
				nodeEnv: 'development',
				authSessionSecret: 'replace-with-32-plus-char-random-secret',
				authEncryptionKey: VALID_ENCRYPTION_KEY
			})
		).toThrow(/placeholder/);

		expect(() =>
			mod.resolveServerConfig({
				nodeEnv: 'production',
				authSessionSecret: VALID_SESSION_SECRET,
				authEncryptionKey: 'replace-with-32-plus-char-encryption-secret'
			})
		).toThrow(/placeholder/);
	});

	it('resolves valid distinct 32+ char secrets in production cleanly', async () => {
		mockEnv.NODE_ENV = 'production';
		mockEnv.VERCEL = '1';
		mockEnv.VERCEL_ENV = 'production';
		mockEnv.AUTH_SESSION_SECRET = VALID_SESSION_SECRET;
		mockEnv.AUTH_ENCRYPTION_KEY = VALID_ENCRYPTION_KEY;

		const mod = await loadEnvModule();
		const config = mod.getServerConfig();

		expect(config.sessionSecret).toBe(VALID_SESSION_SECRET);
		expect(config.encryptionKey).toBe(VALID_ENCRYPTION_KEY);
		expect(mod.isRuntimeIndexSyncEnabled()).toBe(false);
	});

	it('resolves outbound email origin against configured APP_ORIGIN allowlist', async () => {
		const mod = await loadEnvModule();
		const config = mod.resolveServerConfig({
			nodeEnv: 'production',
			authSessionSecret: VALID_SESSION_SECRET,
			authEncryptionKey: VALID_ENCRYPTION_KEY,
			appOrigin: 'https://sidequest.example, https://preview.sidequest.example'
		});

		expect(mod.resolveTrustedAppOrigin(config, 'https://preview.sidequest.example/reset')).toBe(
			'https://preview.sidequest.example'
		);
		expect(mod.resolveTrustedAppOrigin(config, 'https://evil-host.example')).toBe(
			'https://sidequest.example'
		);
	});

	it('resolves legal operator disclosures with neutral defaults and configured overrides', async () => {
		const mod = await loadEnvModule();
		const defaultConfig = mod.resolveServerConfig({ nodeEnv: 'development' });
		expect(mod.getLegalConfig(defaultConfig)).toEqual({
			operatorName: 'Side Quest',
			contactEmail: '',
			governingLaw: 'United States (jurisdiction of platform operator)'
		});

		const customConfig = mod.resolveServerConfig({
			nodeEnv: 'development',
			legalOperatorName: 'Apex Studio LLC',
			legalContactEmail: 'legal@apexstudio.example',
			legalGoverningLaw: 'California, USA'
		});
		expect(mod.getLegalConfig(customConfig)).toEqual({
			operatorName: 'Apex Studio LLC',
			contactEmail: 'legal@apexstudio.example',
			governingLaw: 'California, USA'
		});
		expect(customConfig.disabledGames).toEqual([]);

		const killSwitchConfig = mod.resolveServerConfig({
			nodeEnv: 'development',
			disabledGames: ' ping-pong , NEON-DASH , ping-pong '
		});
		expect(killSwitchConfig.disabledGames).toEqual(['ping-pong', 'neon-dash']);
	});
});
