import { expect, test } from '@playwright/test';

test.describe('Multi-game Hub launcher', () => {
	test('renders Game Hub at /, toggles Day/Night mode, launches Kerb Racing, and returns cleanly', async ({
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

		await page.goto('/');
		await expect(page).toHaveTitle(/Side Quest/);
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
		await expect(page.getByTestId('game-card-kerb-racing')).toBeVisible();

		// Verify Day -> Night theme switch and reload persistence
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByTestId('theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
		await page.reload();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
		await page.getByTestId('theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');

		// Check zero horizontal overflow on hub (desktop & mobile)
		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);

		await page.setViewportSize({ width: 1280, height: 720 });
		await expect(page.getByTestId('leaderboard-section')).toBeVisible();
		await page.getByTestId('board-tab-kerb').click();
		await page.getByTestId('board-tab-global').click();

		await page.getByTestId('auth-button').click();
		await expect(page.getByTestId('auth-modal')).toBeVisible();
		await expect(page.getByTestId('google-login-btn')).toBeVisible();
		await page.getByTestId('auth-close-btn').click();
		await expect(page.getByTestId('auth-modal')).toBeHidden();

		await page.getByTestId('play-game-kerb-racing').click();
		await expect(page.getByTestId('auth-modal')).toBeVisible();
		await expect(page.getByTestId('google-login-btn')).toBeVisible();
		await expect(page.getByTestId('guest-continue-btn')).toBeVisible();
		await page.getByTestId('guest-continue-btn').click();

		await expect(page).toHaveURL(/\/games\/kerb-racing$/);
		await expect(page).toHaveTitle(/Kerb Racing/);
		await expect(page.getByLabel('Kerb Racing 3D Viewport')).toBeVisible();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		// Verify theme toggle & atmosphere selector inside Kerb Racing
		await page.getByTestId('menu-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
		await page.getByTestId('open-select-btn').click();
		await page.getByTestId('atmosphere-night').click();
		await page.getByTestId('car-card-v10').click();
		await page.getByTestId('select-back-btn').click();

		// Verify guest sessionStorage does NOT leak into a fresh browser context (ephemeral on session close)
		const freshContext = await page.context().browser()?.newContext();
		if (freshContext) {
			const freshPage = await freshContext.newPage();
			await freshPage.goto('/games/kerb-racing');
			await expect(freshPage.getByTestId('game-access-gate')).toBeVisible();
			const leakedGuestSave = await freshPage.evaluate(() =>
				window.sessionStorage.getItem('sq_game_v1_kerb-racing')
			);
			expect(leakedGuestSave).toBeNull();
			await freshContext.close();
		}

		// Return to Game Hub and verify persisted Night theme + clean teardown
		await page.getByTestId('back-to-hub-link').click();
		await expect(page).toHaveURL(/\/$/);
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('mounts unknown dynamic route fallback, perf monitor, and passes 5x enter/exit leak stress cycle cleanly', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/games/nonexistent-arcade-slug');
		await expect(page.getByTestId('unknown-game-route')).toBeVisible();

		await page.goto('/games/kerb-racing?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('perf-monitor')).toBeVisible();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		for (let i = 0; i < 4; i += 1) {
			await page.getByTestId('back-to-hub-link').click();
			await expect(page.getByTestId('game-hub')).toBeVisible();
			await page.getByTestId('play-game-kerb-racing').click();
			await expect(page.getByLabel('Kerb Racing 3D Viewport')).toBeVisible();
			await expect(page.getByTestId('main-menu')).toBeVisible();
		}

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('filters lobby categories, verifies OpenGraph tags, and stress-tests GameShell controls', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/');
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			'/og/hub.png'
		);
		await page.getByTestId('filter-cat-racing').click();
		await expect(page.getByTestId('game-card-kerb-racing')).toBeVisible();
		await expect(page.getByTestId('game-card-ping-pong')).toHaveCount(0);
		await page.getByTestId('filter-cat-all').click();
		await expect(page.getByTestId('game-card-ping-pong')).toBeVisible();

		// Enter Ping Pong and verify OG meta, GameShell top bar, rapid [R] x10 spam, resize & mute
		await page.getByTestId('play-game-ping-pong').click();
		await page.getByTestId('guest-continue-btn').click();
		await expect(page).toHaveURL(/\/games\/ping-pong$/);
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			'/og/ping-pong.png'
		);
		await expect(page.getByTestId('game-shell-bar')).toBeVisible();

		await page.getByTestId('shell-controls-btn').click();
		await expect(page.getByTestId('shell-controls-overlay')).toBeVisible();
		await page.getByTestId('shell-shake-toggle').click();
		await expect(page.getByTestId('shell-shake-toggle')).toContainText('Off');
		await page.getByTestId('shell-shake-toggle').click();
		await page.getByTestId('shell-controls-btn').click();

		await page.getByRole('button', { name: 'Start match' }).click();
		for (let i = 0; i < 10; i += 1) {
			await page.keyboard.press('KeyR');
		}
		await expect(page.getByLabel('Ping Pong court')).toBeVisible();

		// Toggle mute mid-BGM via GameShell and resize mid-run desktop -> mobile -> desktop
		const muteBtn = page.getByTestId('shell-mute-btn');
		await muteBtn.click();
		await expect(muteBtn).toHaveAttribute('aria-pressed', 'true');
		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
		await page.setViewportSize({ width: 1280, height: 720 });

		// Return to Ping Pong setup and verify persistent mute carries across into Kerb Racing
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Match setup' }).click();
		await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();

		await page.goto('/games/kerb-racing');
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			'/og/kerb-racing.png'
		);
		await expect(page.getByTestId('shell-mute-btn')).toHaveAttribute('aria-pressed', 'true');
		await page.getByTestId('shell-mute-btn').click();
		await expect(page.getByTestId('shell-mute-btn')).toHaveAttribute('aria-pressed', 'false');

		await page.getByTestId('drive-now-btn').click();
		await expect(page.getByLabel('Club Circuit minimap')).toBeVisible();
		await page.evaluate(() => window.dispatchEvent(new Event('blur')));
		await expect(page.getByTestId('pause-modal')).toBeVisible();

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('requires confirmation modal before signing out when signed in', async ({ page }) => {
		let signedIn = true;
		let logoutCalls = 0;

		await page.route('**/api/auth/me', (route) =>
			route.fulfill({
				json: {
					online: true,
					googleEnabled: false,
					user: signedIn ? { id: 'u-test-1', handle: 'apex_driver' } : null
				}
			})
		);
		await page.route('**/api/account/overview', (route) =>
			route.fulfill({ json: { globalPoints: 0, summaries: {} } })
		);
		await page.route('**/api/auth/logout', (route) => {
			logoutCalls += 1;
			signedIn = false;
			return route.fulfill({ json: { ok: true } });
		});

		await page.goto('/');
		const authBtn = page.getByTestId('auth-button');
		await expect(authBtn).toContainText('apex_driver');

		// Clicking sign out opens confirmation modal instead of immediately logging out
		await authBtn.click();
		await expect(page.getByTestId('signout-modal')).toBeVisible();
		await expect(page.getByTestId('signout-modal')).toContainText('apex_driver');
		expect(logoutCalls).toBe(0);

		// Cancel keeps session active
		await page.getByTestId('signout-cancel-btn').click();
		await expect(page.getByTestId('signout-modal')).toBeHidden();
		await expect(authBtn).toContainText('apex_driver');
		expect(logoutCalls).toBe(0);

		// Escape keeps session active
		await authBtn.click();
		await expect(page.getByTestId('signout-modal')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('signout-modal')).toBeHidden();
		expect(logoutCalls).toBe(0);

		// Confirm logs out cleanly
		await authBtn.click();
		await page.getByTestId('signout-confirm-btn').click();
		await expect(page.getByTestId('signout-modal')).toBeHidden();
		await expect(authBtn).toHaveText('Sign In');
		expect(logoutCalls).toBe(1);
	});
});
