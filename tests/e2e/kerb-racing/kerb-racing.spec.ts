import { expect, test } from '@playwright/test';

test.describe('Phase 6 — Full Kerb Racing E2E Polish & Mobile Touch Controls', () => {
	test('verifies camera cycling, Time Trial rewind, mobile touch controls at 390x844, and hub exit', async ({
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

		// Open Circuits, Mode & Garage and pick Time Trial + Night lighting
		await page.getByTestId('open-select-btn').click();
		await expect(page.getByTestId('level-select')).toBeVisible();
		await page.getByTestId('mode-time-trial').click();
		await page.getByTestId('atmosphere-night').click();
		await page.getByTestId('launch-track-btn').click();

		// Time Trial starts immediately without countdown
		await expect(page.getByTestId('lap-counter')).toHaveText('LAP 1/3');
		await expect(page.getByTestId('camera-mode-btn')).toHaveText('Cam: Chase');

		// Cycle cameras via keyboard (C) and HUD button
		await page.keyboard.press('KeyC');
		await expect(page.getByTestId('camera-mode-btn')).toHaveText('Cam: Hood');
		await page.getByTestId('camera-mode-btn').click();
		await expect(page.getByTestId('camera-mode-btn')).toHaveText('Cam: High');
		await page.keyboard.press('KeyC');
		await expect(page.getByTestId('camera-mode-btn')).toHaveText('Cam: Chase');

		// Accelerate and verify Time Trial Backspace Rewind works smoothly
		const speedEl = page.getByTestId('speed-value');
		await page.keyboard.down('KeyW');
		await expect
			.poll(async () => Number((await speedEl.textContent()) ?? '0'), { timeout: 5000 })
			.toBeGreaterThanOrEqual(40);
		await page.keyboard.up('KeyW');

		await page.keyboard.down('Backspace');
		await expect(page.getByTestId('rewind-indicator')).toBeVisible();
		await page.waitForTimeout(350);
		await page.keyboard.up('Backspace');

		// Verify mobile touch controls at 390x844 with simultaneous steer + throttle and zero overflow
		await page.setViewportSize({ width: 390, height: 844 });
		await page.keyboard.press('KeyR');
		await expect
			.poll(async () => Number((await speedEl.textContent()) ?? '0'), { timeout: 3000 })
			.toBe(0);

		await page.getByTestId('touch-toggle-btn').click();
		await expect(page.getByTestId('touch-controls')).toBeVisible();

		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
		expect(mobileOverflow.scrollHeight).toBeLessThanOrEqual(mobileOverflow.innerHeight);

		// Multi-touch simultaneous throttle (pointerId 1) + steer left (pointerId 2)
		await page.dispatchEvent('[data-testid="touch-throttle"]', 'pointerdown', {
			pointerId: 1,
			bubbles: true
		});
		await page.dispatchEvent('[data-testid="touch-steer-left"]', 'pointerdown', {
			pointerId: 2,
			bubbles: true
		});
		await expect
			.poll(async () => Number((await speedEl.textContent()) ?? '0'), { timeout: 5000 })
			.toBeGreaterThanOrEqual(25);
		await page.dispatchEvent('[data-testid="touch-steer-left"]', 'pointerup', {
			pointerId: 2,
			bubbles: true
		});
		await page.dispatchEvent('[data-testid="touch-throttle"]', 'pointerup', {
			pointerId: 1,
			bubbles: true
		});

		// Pause -> Quit to Menu -> Return to Side Quest Hub
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('pause-modal')).toBeVisible();
		await page.getByTestId('quit-menu-btn').click();
		await expect(page.getByTestId('main-menu')).toBeVisible();

		await page.getByTestId('back-to-hub-link').click();
		await expect(page.getByTestId('game-hub')).toBeVisible();

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});
});
