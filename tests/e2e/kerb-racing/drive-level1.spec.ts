import { expect, test } from '@playwright/test';

test.describe('Phase 2 drivable Level 1 slice', () => {
	test('accelerates, steers, resets on Club Circuit without console errors', async ({ page }) => {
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

		const canvas = page.getByLabel('Kerb Racing 3D Viewport');
		await expect(canvas).toBeVisible();

		await page.getByTestId('drive-now-btn').click();

		const speedEl = page.getByTestId('speed-value');
		await expect(speedEl).toHaveText('0');

		// Wait for F1 starting grid lights out before accelerating (software WebGL runs <60fps in headless CI)
		await expect(page.getByTestId('countdown-overlay')).toBeHidden({ timeout: 18000 });

		// Hold throttle to accelerate along the main straight
		await page.keyboard.down('KeyW');
		await expect
			.poll(async () => Number((await speedEl.textContent()) ?? '0'), { timeout: 5000 })
			.toBeGreaterThanOrEqual(35);

		// Steer gently while moving
		await page.keyboard.down('KeyD');
		await page.waitForTimeout(300);
		await page.keyboard.up('KeyD');
		await page.keyboard.up('KeyW');

		// Reset car cleanly onto centerline
		await page.keyboard.press('KeyR');
		await expect
			.poll(async () => Number((await speedEl.textContent()) ?? '0'), { timeout: 3000 })
			.toBe(0);

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});
});
