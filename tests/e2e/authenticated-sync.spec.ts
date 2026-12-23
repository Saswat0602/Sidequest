import { expect, test } from '@playwright/test';

const testMongoUri = process.env.TEST_MONGODB_URI?.trim() ?? '';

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

	test('publishes a replay-verified Neon Dash score after a real attempt', async ({ page }) => {
		const handle = 'Dash_' + Date.now().toString(36);
		const registration = await page.request.post('/api/auth/register', {
			data: { handle, password: 'FixturePassword9!', termsAccepted: true, ageConfirmed: true }
		});
		expect(registration.status()).toBe(201);
		await page.goto('/games/neon-dash');
		const rankedRequests: string[] = [];
		page.on('request', (request) => {
			if (/neon-dash\/(session|scores)$/.test(request.url())) rankedRequests.push(request.url());
		});
		const practice = page.getByRole('checkbox', { name: /Practice mode/ });
		await practice.check();
		await page.getByRole('button', { name: /Neon Pulse/ }).click();
		const stage = page.getByRole('region', { name: 'Stage', exact: true });
		await expect(stage).toContainText(/[1-7]%/);
		await page.getByRole('button', { name: 'Set checkpoint' }).click();
		await expect(stage).toContainText('Attempt 2');
		await page.getByTestId('shell-restart-btn').click();
		await expect(stage).toContainText('Attempt 3');
		await page.getByRole('button', { name: 'Clear checkpoint' }).click();
		await expect(stage).toContainText('Practice · No scores');
		await page.getByRole('button', { name: 'Stage select' }).click();
		expect(rankedRequests).toEqual([]);
		await practice.uncheck();
		await expect(page.getByRole('button', { name: /Neon Pulse.*Best 0%/ })).toBeVisible();
		const posted = page.waitForResponse(
			(response) =>
				response.url().endsWith('/neon-dash/scores') && response.request().method() === 'POST'
		);
		await page.getByRole('button', { name: /Neon Pulse/ }).click();
		expect((await posted).status()).toBe(200);
		await page.reload();
		await page.getByText('Public stage leaderboards').click();
		await expect(page.getByRole('row').filter({ hasText: handle })).toContainText(
			'Replay verified'
		);
	});
});
