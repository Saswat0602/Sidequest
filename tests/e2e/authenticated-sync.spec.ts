import { expect, test } from '@playwright/test';

const testMongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';
const requireMongo = process.env.REQUIRE_MONGO_INTEGRATION === '1';

if (requireMongo && !testMongoUri) {
	throw new Error('REQUIRE_MONGO_INTEGRATION=1 is set but TEST_MONGODB_URI is empty.');
}

test.describe('Unmocked MongoDB authenticated registration, sync & cross-context recovery', () => {
	test.skip(!testMongoUri, 'Set TEST_MONGODB_URI to execute unmocked authenticated sync E2E');

	test('registers, restores a saved Kerb Racing garage in a fresh browser, and deletes the test account', async ({
		browser,
		page
	}) => {
		const uniqueHandle =
			`E2E_${Date.now().toString(36)}_${Math.floor(Math.random() * 900 + 100)}`.slice(0, 20);
		const password = 'E2eStrongPassword9!';

		await page.goto('/games/kerb-racing');
		await expect(page.getByTestId('game-access-gate')).toBeVisible();
		await page.getByTestId('gate-signin-btn').click();
		await page.getByTestId('auth-tab-register').click();

		await page.locator('#auth-handle').fill(uniqueHandle);
		await page.locator('#auth-email').fill(`${uniqueHandle.toLowerCase()}@example.com`);
		await page.locator('#auth-password').fill(password);
		await page.getByTestId('auth-consent-checkbox').check();

		const regResponse = page.waitForResponse(
			(res) => res.url().includes('/api/auth/register') && res.request().method() === 'POST'
		);
		await page.getByTestId('auth-submit-btn').click();
		expect((await regResponse).status()).toBe(201);

		await expect(page.getByTestId('main-menu')).toBeVisible();
		await page.reload();
		await expect(page.getByTestId('game-access-gate')).toHaveCount(0);
		await expect(page.getByTestId('main-menu')).toBeVisible();

		// Modify garage settings -> triggers real PUT /api/games/kerb-racing/state onto MongoDB
		await page.getByTestId('open-select-btn').click();
		const stateSync = page.waitForResponse(
			(res) =>
				res.url().includes('/api/games/kerb-racing/state') && res.request().method() === 'PUT'
		);
		await page.getByTestId('car-card-v10').click();
		await page.getByTestId('handling-sport').click();
		expect((await stateSync).status()).toBe(200);
		await page.getByTestId('select-back-btn').click();
		await expect(page.getByTestId('main-menu')).toContainText('Formula V10 · Sport');

		// Verify Hub overview reflects synced state from real MongoDB
		await page.getByTestId('shell-hub-link').click();
		await expect(page.getByTestId('game-hub')).toBeVisible();

		// Open completely fresh browser context -> sign in with created account -> confirm Mongo restoration
		const freshContext = await browser.newContext();
		try {
			const freshPage = await freshContext.newPage();
			await freshPage.goto('/games/kerb-racing');
			await expect(freshPage.getByTestId('game-access-gate')).toBeVisible();
			await freshPage.getByTestId('gate-signin-btn').click();
			await freshPage.locator('#auth-handle').fill(uniqueHandle);
			await freshPage.locator('#auth-password').fill(password);

			const loginRes = freshPage.waitForResponse(
				(res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST'
			);
			await freshPage.getByTestId('auth-submit-btn').click();
			expect((await loginRes).status()).toBe(200);

			await expect(freshPage.getByTestId('main-menu')).toContainText('Formula V10 · Sport');
			const deletion = await freshPage.request.delete('/api/account', {
				data: { confirmHandle: uniqueHandle }
			});
			expect(deletion.status()).toBe(200);
			expect(await deletion.json()).toEqual({ ok: true, deleted: true });

			await page.goto('/games/kerb-racing');
			await expect(page.getByTestId('game-access-gate')).toBeVisible();
		} finally {
			await freshContext.close();
		}
	});
});
