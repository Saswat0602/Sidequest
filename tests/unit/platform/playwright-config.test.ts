import { afterEach, describe, expect, it, vi } from 'vitest';

const applicationUri = 'mongodb://application.example.invalid:27017/app';
const testUri = 'mongodb://test.example.invalid:27017/?replicaSet=sidequestTest';

async function loadConfig(uri: string, required = '') {
	vi.resetModules();
	vi.stubEnv('MONGODB_URI', applicationUri);
	vi.stubEnv('MONGODB_DB_NAME', 'application_fixture');
	vi.stubEnv('ENABLE_RUNTIME_INDEX_SYNC', 'true');
	vi.stubEnv('TEST_MONGODB_URI', uri);
	vi.stubEnv('REQUIRE_MONGO_INTEGRATION', required);
	return (await import('../../../playwright.config.js')).default;
}

afterEach(() => vi.unstubAllEnvs());

describe('Playwright database isolation', () => {
	it('clears application database settings when only an application URI is inherited', async () => {
		const config = await loadConfig('   ');
		expect(config.globalTeardown).toBeUndefined();
		expect(config.webServer).toMatchObject({
			reuseExistingServer: false,
			env: { MONGODB_URI: '', MONGODB_DB_NAME: '', ENABLE_RUNTIME_INDEX_SYNC: 'false' }
		});
	});

	it('uses a fresh test-only database and runs indexes before starting the server', async () => {
		const first = await loadConfig(testUri, '1');
		const second = await loadConfig(testUri, '1');
		const database: unknown = first.metadata?.testMongoDatabase;
		expect(database).toMatch(/^side_quest_e2e_[a-f0-9]{32}$/);
		expect(database).not.toBe(second.metadata?.testMongoDatabase);
		expect(first.globalTeardown).toBe('./tests/e2e/dispose-database.ts');
		const server = first.webServer;
		if (!server || Array.isArray(server)) throw new Error('Expected one Playwright web server.');
		expect(server.command).toMatch(/^npm run build && npm run db:indexes && npm run preview/);
		expect(server).toMatchObject({
			reuseExistingServer: false,
			env: {
				MONGODB_URI: testUri,
				MONGODB_DB_NAME: database,
				ENABLE_RUNTIME_INDEX_SYNC: 'false'
			}
		});
	});

	it('rejects missing test credentials even if application credentials are inherited', async () => {
		await expect(loadConfig('', '1')).rejects.toThrow('requires an explicit TEST_MONGODB_URI');
	});
});
