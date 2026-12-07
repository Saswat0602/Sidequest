import { expect, test } from '@playwright/test';

test.describe('Multi-game Hub launcher', () => {
	test('renders Game Hub at /, launches Kerb Racing, and returns cleanly', async ({ page }) => {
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
		await expect(page).toHaveTitle(/Kerb Arcade/);
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await expect(page.getByRole('heading', { name: /Precision browser games/i })).toBeVisible();
		await expect(page.getByTestId('game-card-kerb-racing')).toBeVisible();

		// Check zero horizontal overflow on hub (desktop & mobile)
		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);

		await page.setViewportSize({ width: 1280, height: 720 });
		await page.getByTestId('play-game-kerb-racing').click();

		await expect(page).toHaveURL(/\/games\/kerb-racing$/);
		await expect(page).toHaveTitle(/Kerb Racing/);
		await expect(page.getByLabel('Kerb Racing 3D Viewport')).toBeVisible();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		// Return to Game Hub and verify clean teardown
		await page.getByTestId('back-to-hub-link').click();
		await expect(page).toHaveURL(/\/$/);
		await expect(page.getByTestId('game-hub')).toBeVisible();

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});
});
