import { randomUUID } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const chromiumLaunchArgs = [
	'--use-gl=angle',
	'--use-angle=swiftshader',
	'--enable-webgl',
	'--ignore-gpu-blocklist'
];

const testMongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';
if (process.env.REQUIRE_MONGO_INTEGRATION === '1' && !testMongoUri) {
	throw new Error('REQUIRE_MONGO_INTEGRATION=1 requires an explicit TEST_MONGODB_URI.');
}
const testMongoDatabase = testMongoUri ? `side_quest_e2e_${randomUUID().replaceAll('-', '')}` : '';
const baseURL = 'http://127.0.0.1:4173';
const previewCommand = 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort';
const indexCommand = testMongoUri ? 'npm run db:indexes && ' : '';

export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: 'list',
	metadata: { testMongoDatabase },
	...(testMongoUri ? { globalTeardown: './tests/e2e/dispose-database.ts' } : {}),
	use: {
		baseURL,
		trace: 'on-first-retry'
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				launchOptions: { args: chromiumLaunchArgs }
			}
		},
		{
			name: 'webkit',
			use: {
				...devices['Desktop Safari']
			}
		},
		{
			name: 'mobile-chrome',
			use: {
				...devices['Pixel 7'],
				viewport: { width: 390, height: 844 },
				launchOptions: { args: chromiumLaunchArgs }
			}
		}
	],
	webServer: {
		command: `npm run build && ${indexCommand}${previewCommand}`,
		url: baseURL,
		reuseExistingServer: false,
		timeout: 120_000,
		env: {
			MONGODB_URI: testMongoUri,
			MONGODB_DB_NAME: testMongoDatabase,
			ENABLE_RUNTIME_INDEX_SYNC: 'false',
			APP_ORIGIN: baseURL,
			AUTH_SESSION_SECRET: 'playwright-e2e-session-secret-0123456789abcd',
			AUTH_ENCRYPTION_KEY: 'playwright-e2e-encryption-key-0123456789abcd',
			SMTP_HOST: '',
			SENTRY_DSN: ''
		}
	}
});
