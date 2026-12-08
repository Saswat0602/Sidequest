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

		// Level 1 unlocked, Levels 2-4 locked by default
		await expect(page.getByTestId('track-card-club-circuit')).toBeEnabled();
		await expect(page.getByTestId('track-card-azure-bay')).toBeDisabled();
		await expect(page.getByTestId('track-card-stelvio-park')).toBeDisabled();
		await expect(page.getByTestId('track-card-kerbstone-gp')).toBeDisabled();

		// Select Formula V10, Cobalt Blue livery, and Pro handling, verify Race mode
		await page.getByTestId('car-card-v10').click();
		await page.getByTestId('livery-cobalt').click();
		await page.getByTestId('handling-pro').click();
		await expect(page.getByTestId('mode-race')).toHaveAttribute('aria-pressed', 'true');

		// Reload and confirm garage selections persisted in localStorage
		await page.reload();
		await expect(page.getByTestId('main-menu')).toContainText('Formula V10 · Pro');

		// Launch grid race from Main Menu -> verify F1 countdown & Position HUD -> Pause -> Quit to Menu
		await page.getByTestId('drive-now-btn').click();
		await expect(page.getByTestId('lap-counter')).toHaveText('LAP 1/3');
		await expect(page.getByTestId('race-position')).toHaveText('P4/4');
		await expect(page.getByTestId('countdown-overlay')).toBeVisible();

		await page.keyboard.press('Escape');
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
