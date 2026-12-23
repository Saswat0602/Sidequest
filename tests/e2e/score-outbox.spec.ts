import { expect, test, type Page } from '@playwright/test';
import type { PublicUser } from '#lib/platform/leaderboard/types.js';

async function signIn(page: Page, handle: string): Promise<void> {
	await page.getByTestId('auth-button').click();
	await page.locator('#auth-handle').fill(handle);
	await page.locator('#auth-password').fill('fixture-password');
	await page.getByTestId('auth-submit-btn').click();
	await expect(page.getByTestId('auth-button')).toContainText(handle);
}

async function signOut(page: Page): Promise<void> {
	await page.getByTestId('auth-button').click();
	await page.getByTestId('signout-confirm-btn').click();
	await expect(page.getByTestId('auth-button')).toHaveText('Sign In');
}

test('retains an unsent score on sign-out and uploads it only on the original account', async ({
	page
}) => {
	const original: PublicUser = {
		id: 'original-driver',
		handle: 'OriginalDriver',
		authProvider: 'local',
		hasEmail: false
	};
	const other: PublicUser = { ...original, id: 'another-driver', handle: 'AnotherDriver' };
	let signedIn: PublicUser | null = original;
	const postedAccounts: (string | undefined)[] = [];
	const key = `sq_score_outbox_v1/${original.id}/kerb-racing/legacy-attempt`;
	await page.clock.install();
	await page.addInitScript((storageKey) => {
		localStorage.setItem(
			storageKey,
			JSON.stringify({ boardKey: 'club-circuit:time-trial', value: 35000 })
		);
	}, key);
	await page.route('**/api/auth/me', (route) =>
		route.fulfill({ json: { online: true, user: signedIn } })
	);
	let failLogout = true;
	await page.route('**/api/auth/logout', (route) => {
		if (failLogout) {
			failLogout = false;
			return route.fulfill({ status: 503, json: { retryable: true } });
		}
		signedIn = null;
		return route.fulfill({ json: { ok: true } });
	});
	await page.route('**/api/auth/login', (route) => {
		const body = route.request().postData() ?? '';
		signedIn = body.includes(other.handle) ? other : original;
		return route.fulfill({ json: { user: signedIn } });
	});
	await page.route('**/api/account/overview', (route) =>
		route.fulfill({ json: { globalPoints: 0, summaries: {} } })
	);
	await page.route('**/api/games/kerb-racing/scores', (route) => {
		postedAccounts.push(route.request().headers()['x-sidequest-account']);
		return postedAccounts.length === 1
			? route.fulfill({ status: 429, headers: { 'Retry-After': '20' }, json: { retryable: true } })
			: route.fulfill({ status: 200, json: { online: true } });
	});

	const deferred = page.waitForResponse(
		(response) => response.url().endsWith('/kerb-racing/scores') && response.status() === 429
	);
	await page.goto('/');
	await deferred;
	await expect
		.poll(() => page.evaluate((storageKey) => localStorage.getItem(storageKey), key))
		.toContain('retryAt');
	await page.getByTestId('auth-button').click();
	await page.getByTestId('signout-confirm-btn').click();
	await expect(page.getByRole('alert')).toContainText('Sign out failed');
	await expect(page.getByTestId('auth-button')).toContainText(original.handle);
	await expect
		.poll(() => page.evaluate((storageKey) => localStorage.getItem(storageKey), key))
		.toContain('retryAt');
	await page.getByTestId('signout-cancel-btn').click();
	await signOut(page);
	await signIn(page, other.handle);
	await page.clock.fastForward(21_000);
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	await expect(page.getByTestId('auth-button')).toContainText(other.handle);
	expect(postedAccounts).toEqual([original.id]);
	expect(await page.evaluate((storageKey) => localStorage.getItem(storageKey), key)).not.toBeNull();

	await signOut(page);
	const retried = page.waitForResponse(
		(response) => response.url().endsWith('/kerb-racing/scores') && response.ok()
	);
	await signIn(page, original.handle);
	await retried;
	await expect
		.poll(() => page.evaluate((storageKey) => localStorage.getItem(storageKey), key))
		.toBeNull();
	expect(postedAccounts).toEqual([original.id, original.id]);
});
