import { expect, test } from '@playwright/test';

test('a signed-in save survives closing the tab after an upload failure', async ({
	page,
	context
}) => {
	const user = {
		id: 'save-retry-account',
		handle: 'SaveRetryDriver',
		authProvider: 'local',
		hasEmail: false
	};
	let online = false;
	await context.route('**/api/auth/me', (route) => route.fulfill({ json: { online: true, user } }));
	await context.route('**/api/account/overview', (route) =>
		route.fulfill({ json: { globalPoints: 0, summaries: {} } })
	);
	await context.route('**/api/games/kerb-racing/state', (route) => {
		if (route.request().method() === 'GET') {
			return route.fulfill({ json: { envelope: { state: { version: 1, records: {} } } } });
		}
		if (!online) return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
		const state: unknown = route.request().postDataJSON();
		return route.fulfill({
			json: {
				envelope: { state, saveRevision: route.request().headers()['x-sidequest-save-revision'] }
			}
		});
	});

	await page.goto('/games/kerb-racing');
	await page.getByTestId('open-select-btn').click();
	const failed = page.waitForResponse(
		(response) => response.url().endsWith('/kerb-racing/state') && response.status() === 503
	);
	await page.getByTestId('car-card-v10').click();
	const firstRevision = (await failed).request().headers()['x-sidequest-save-revision'];
	expect(firstRevision).toBeTruthy();
	await expect(page.getByTestId('save-sync-status')).toHaveText('Cloud save pending');
	await page.close();

	const freshTab = await context.newPage();
	const retryWhileOffline = freshTab.waitForResponse(
		(response) => response.url().endsWith('/kerb-racing/state') && response.status() === 503
	);
	await freshTab.goto('/games/kerb-racing');
	await expect(freshTab.getByTestId('main-menu')).toContainText('Formula V10');
	await expect(freshTab.getByTestId('save-sync-status')).toBeVisible();
	await retryWhileOffline;
	online = true;
	const retried = freshTab.waitForResponse(
		(response) =>
			response.url().endsWith('/kerb-racing/state') &&
			response.request().method() === 'PUT' &&
			response.ok()
	);
	await freshTab.evaluate(() => window.dispatchEvent(new Event('online')));
	const headers = (await retried).request().headers();
	expect(headers['x-sidequest-account']).toBe(user.id);
	expect(headers['x-sidequest-save-revision']).toBe(firstRevision);
	await expect(freshTab.getByTestId('save-sync-status')).toHaveCount(0);
	await expect(freshTab.getByTestId('main-menu')).toContainText('Formula V10');
});
