import { defineConfig, devices } from '@playwright/test';

const chromiumLaunchArgs = [
	'--use-gl=angle',
	'--use-angle=swiftshader',
	'--enable-webgl',
	'--ignore-gpu-blocklist'
];

const mongoUri = process.env.TEST_MONGODB_URI?.trim() || process.env.MONGODB_URI?.trim() || '';

export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: 'list',
	use: {
		baseURL: 'http://127.0.0.1:4173',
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
		command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
		url: 'http://127.0.0.1:4173',
		reuseExistingServer: !process.env.CI && !process.env.TEST_MONGODB_URI,
		timeout: 120_000,
		env: {
			...process.env,
			MONGODB_URI: mongoUri,
			...(mongoUri
				? {
						ENABLE_RUNTIME_INDEX_SYNC: 'true',
						MONGODB_DB_NAME:
							process.env.MONGODB_DB_NAME ||
							`side_quest_e2e_${process.env.GITHUB_RUN_ID || 'local'}`,
						AUTH_SESSION_SECRET:
							process.env.AUTH_SESSION_SECRET || 'playwright-e2e-session-secret-0123456789abcd',
						AUTH_ENCRYPTION_KEY:
							process.env.AUTH_ENCRYPTION_KEY || 'playwright-e2e-encryption-key-0123456789abcd'
					}
				: {})
		}
	}
});
