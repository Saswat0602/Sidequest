import { expect, test } from '@playwright/test';

test.describe('Phase 4 menus, garage, multi-level selection, and persistence', () => {
	test('navigates menu -> garage/circuits -> racing -> pause -> menu and persists choices', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];

		page.on('console', (msg) => {
			if (msg.type() === 'error') {
				consoleErrors.push(msg.text());
			}
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/games/kerb-racing');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		// Open Circuits & Garage
		await page.getByTestId('open-select-btn').click();
		await expect(page.getByTestId('level-select')).toBeVisible();

		// All 6 circuits unlocked in Free Play
		await expect(page.getByTestId('track-card-club-circuit')).toBeEnabled();
		await expect(page.getByTestId('track-card-azure-bay')).toBeEnabled();
		await expect(page.getByTestId('track-card-stelvio-park')).toBeEnabled();
		await expect(page.getByTestId('track-card-kerbstone-gp')).toBeEnabled();
		await expect(page.getByTestId('track-card-monza-straights')).toBeEnabled();
		await expect(page.getByTestId('track-card-suzuka-esses')).toBeEnabled();

		// Select Monza Straights, Reverse, 5 Laps, Ace AI, 11 rivals (12-car grid), Manual Q/E, Line Off
		await page.getByTestId('track-card-monza-straights').click();
		await page.getByTestId('direction-reverse').click();
		await page.getByTestId('laps-5').click();
		await page.getByTestId('ai-ace').click();
		await page.getByTestId('grid-rivals-input').fill('11');
		await page.getByTestId('tx-manual').click();
		await page.getByTestId('racing-line-toggle').click();
		await expect(page.getByTestId('racing-line-toggle')).toHaveAttribute('aria-pressed', 'false');

		// Verify Driver wallet, locked S15 Drift / Formula V10, starter Apex GT3, and 5 Garage upgrade tracks
		await expect(page.getByTestId('car-card-drift')).toBeDisabled();
		await expect(page.getByTestId('unlock-car-drift')).toContainText('Need Lv.3');
		await expect(page.getByTestId('car-card-v10')).toBeDisabled();
		await expect(page.getByTestId('unlock-car-v10')).toContainText('Need Lv.6');
		await expect(page.getByTestId('upgrade-engine')).toBeVisible();
		await expect(page.getByTestId('spec-class-notice')).toContainText('Grand Prix');

		// Select starter Apex GT3, Cobalt Blue livery, and Pro handling, verify Race mode
		await page.getByTestId('car-card-gt3').click();
		await page.getByTestId('livery-cobalt').click();
		await page.getByTestId('handling-pro').click();
		await expect(page.getByTestId('mode-race')).toHaveAttribute('aria-pressed', 'true');

		// Reload and confirm garage & RaceConfig selections persisted
		await page.reload();
		await expect(page.getByTestId('main-menu')).toContainText('Apex GT3 · Pro');
		await expect(page.getByTestId('menu-driver-wallet')).toContainText('Driver Lv.1');
		await expect(page.getByTestId('main-menu')).toContainText('Monza Straights');
		await expect(page.getByTestId('main-menu')).toContainText('5L · ACE · MAN · 12 CARS');

		// Launch 12-car grid race -> verify F1 countdown & Position HUD -> Pause -> Quit to Menu
		await page.getByTestId('drive-now-btn').click();
		await expect(page.getByTestId('lap-counter')).toHaveText('LAP 1/5');
		await expect(page.getByTestId('race-position')).toHaveText('P12/12');
		await expect(page.getByTestId('countdown-overlay')).toBeVisible();

		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('pause-modal')).toBeVisible();
		await page.getByTestId('quit-menu-btn').click();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		// Verify mobile viewport overflow on Menu & Level Select
		await page.setViewportSize({ width: 390, height: 844 });
		await page.getByTestId('open-select-btn').click();
		await expect(page.getByTestId('level-select')).toBeVisible();
		const overflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
		expect(overflow.scrollHeight).toBeLessThanOrEqual(overflow.innerHeight);

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});
});

test('restores a signed-in career on a fresh browser and uploads garage changes', async ({
	page
}) => {
	const user = {
		id: 'cloud-driver',
		handle: 'CloudDriver',
		authProvider: 'local',
		hasEmail: false
	};
	const state = { version: 1, selectedCarId: 'v10', selectedHandling: 'pro', records: {} };

	await page.route('**/api/auth/me', (route) =>
		route.fulfill({ json: { online: true, user, googleEnabled: false } })
	);
	await page.route('**/api/account/overview', (route) =>
		route.fulfill({ json: { online: true, user, globalPoints: 0, summaries: {} } })
	);
	await page.route('**/api/games/kerb-racing/state', async (route) => {
		const request = route.request();
		const incoming: unknown = request.method() === 'PUT' ? request.postDataJSON() : state;
		await route.fulfill({ json: { online: true, envelope: { state: incoming } } });
	});

	const restored = page.waitForResponse(
		(response) => response.url().endsWith('/api/games/kerb-racing/state') && response.ok()
	);
	await page.goto('/games/kerb-racing');
	expect((await restored).request().method()).toBe('GET');
	await expect(page.getByTestId('main-menu')).toContainText('Formula V10 · Pro');

	await page.getByTestId('open-select-btn').click();
	const uploaded = page.waitForRequest(
		(request) =>
			request.url().endsWith('/api/games/kerb-racing/state') && request.method() === 'PUT'
	);
	await page.getByTestId('handling-sport').click();
	expect((await uploaded).postDataJSON()).toMatchObject({
		selectedCarId: 'v10',
		selectedHandling: 'sport'
	});
});

test('retries a queued score after a new browser connection', async ({ page }) => {
	const user = {
		id: 'retry-driver',
		handle: 'RetryDriver',
		authProvider: 'local',
		hasEmail: false
	};
	const key = 'sq_score_outbox_v1/retry-driver/kerb-racing/test-score';
	const score = { boardKey: 'club-circuit:time-trial', value: 35000 };
	await page.addInitScript(
		({ key, score }) => {
			localStorage.setItem(key, JSON.stringify(score));
		},
		{ key, score }
	);
	await page.route('**/api/auth/me', (route) =>
		route.fulfill({ json: { online: true, user, googleEnabled: false } })
	);
	await page.route('**/api/account/overview', (route) =>
		route.fulfill({ json: { online: true, user, globalPoints: 0, summaries: {} } })
	);
	await page.route('**/api/games/kerb-racing/state', (route) =>
		route.fulfill({ json: { online: true, envelope: { state: { version: 1, records: {} } } } })
	);
	let attempts = 0;
	await page.route('**/api/games/kerb-racing/scores', (route) => {
		attempts += 1;
		return route.fulfill({ status: attempts === 1 ? 503 : 200, json: {} });
	});

	const failed = page.waitForResponse(
		(response) =>
			response.url().endsWith('/api/games/kerb-racing/scores') && response.status() === 503
	);
	await page.goto('/games/kerb-racing');
	await failed;
	expect(await page.evaluate((key) => localStorage.getItem(key), key)).not.toBeNull();

	const retried = page.waitForResponse(
		(response) => response.url().endsWith('/api/games/kerb-racing/scores') && response.ok()
	);
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	expect((await retried).request().headers()['x-sidequest-account']).toBe(user.id);
	await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
});
