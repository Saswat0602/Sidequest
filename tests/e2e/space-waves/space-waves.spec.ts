import { expect, test, type Page } from '@playwright/test';
import { expectReleased, readResources } from '../runtime-resources.js';

function trackRuntimeErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') errors.push(msg.text());
	});
	page.on('pageerror', (err) => errors.push(err.message));
	return errors;
}

test.describe('Space Waves (240 Hz PixiJS v8 Precision Arcade)', () => {
	test('launches from Hub, flies with Space, pauses, switches Stages & claims Daily Wheel', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/space-waves');
		await page.getByTestId('guest-continue-btn').click();

		await expect(page.locator('.sw-root canvas')).toBeVisible({ timeout: 15_000 });
		await expect(page.locator('.sw-ready-hint')).toBeVisible();

		// Start run with Space hold & verify HUD advances cleanly
		await page.keyboard.down('Space');
		await page.waitForTimeout(350);
		await page.keyboard.up('Space');
		await page.waitForTimeout(150);

		const pctChip = page.locator('.sw-progress-wrap .sw-chip');
		const pctText = (await pctChip.textContent()) ?? '0%';
		expect(pctText).toMatch(/\d+%|Crashed/);

		// Open Pause via P (or retry first if crashed during hold)
		const retryBtn = page.getByRole('button', { name: /Retry/i });
		if (await retryBtn.isVisible().catch(() => false)) {
			await retryBtn.click();
			await page.keyboard.down('Space');
			await page.waitForTimeout(120);
			await page.keyboard.up('Space');
		}
		await page.keyboard.press('KeyP');
		await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();

		// Toggle Practice Mode from Pause and confirm mobile Q/E buttons appear
		await page.getByRole('button', { name: /Practice Mode/i }).click();
		await expect(page.getByRole('button', { name: /Practice: ON/i })).toBeVisible();
		await page.getByRole('button', { name: 'Resume', exact: true }).click();
		await expect(page.getByRole('button', { name: '+ Flag [Q]' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Undo [E]' })).toBeVisible();

		// Open Stages menu and confirm all 4 World tabs
		await page.getByRole('button', { name: 'Stages' }).click();
		await expect(page.getByRole('button', { name: 'Deep Space' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Neon Grid' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Lava Core' })).toBeVisible();
		await expect(page.getByRole('button', { name: /Singularity/i })).toBeVisible();

		// Open Shop & claim UTC Daily Wheel once
		await page.getByRole('button', { name: 'Shop' }).click();
		await expect(page.getByRole('button', { name: 'Arrows (12)' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Trails (8)' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Colors (12)' })).toBeVisible();
		const spinBtn = page.getByRole('button', { name: 'Spin Daily Wheel' });
		await expect(spinBtn).toBeEnabled();
		await spinBtn.click();
		await expect(page.getByRole('button', { name: 'Wheel Claimed Today' })).toBeDisabled();

		expect(errors).toEqual([]);
	});

	test('renders cleanly on mobile portrait with zero horizontal overflow', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/space-waves');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.locator('.sw-root canvas')).toBeVisible({ timeout: 15_000 });
		const hasOverflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth
		);
		expect(hasOverflow).toBe(false);
		expect(errors).toEqual([]);
	});

	test('releases all Pixi renderers, contexts, textures & frames across 5x Hub cycles', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/space-waves?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.locator('.sw-root canvas')).toBeVisible({ timeout: 15_000 });
		await expect.poll(() => readResources(page)).toMatchObject({ renderers: 1, contexts: 1 });

		for (let cycle = 0; cycle < 5; cycle += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await expectReleased(page);
			if (cycle === 4) break;
			await page.getByTestId('play-game-space-waves').click();
			await expect(page.locator('.sw-root canvas')).toBeVisible({ timeout: 15_000 });
			await expect.poll(() => readResources(page)).toMatchObject({ renderers: 1, contexts: 1 });
		}
		expect(errors).toEqual([]);
	});
});
