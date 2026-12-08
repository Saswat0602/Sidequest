import { expect, test } from '@playwright/test';

test.describe('Phase 1 WebGL viewport', () => {
	test('mounts 3D canvas cleanly with zero console errors or overflow', async ({ page }) => {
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

		await expect(page).toHaveTitle(/Kerb Racing/);
		const iconHref = await page.locator('link[rel="icon"]').getAttribute('href');
		expect(iconHref).toBeTruthy();

		const canvas = page.getByLabel('Kerb Racing 3D Viewport');
		await expect(canvas).toBeVisible();

		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		expect(box?.width ?? 0).toBeGreaterThanOrEqual(300);
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(300);

		const overflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
		expect(overflow.scrollHeight).toBeLessThanOrEqual(overflow.innerHeight);

		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
		expect(mobileOverflow.scrollHeight).toBeLessThanOrEqual(mobileOverflow.innerHeight);

		// Navigating away exercises GameCanvas $effect teardown and WebGL disposal
		await page.goto('about:blank');

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});
});
