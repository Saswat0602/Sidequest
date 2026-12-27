import { expect, test, type Page } from '@playwright/test';
import { expectReleased } from '../runtime-resources.js';

const ARTIFACT_DIR =
	'/Users/saswatranjan/.gemini/antigravity/brain/99a4f77f-8d0f-453d-8d32-ffcf46df9144';

function trackRuntimeErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') errors.push(msg.text());
	});
	page.on('pageerror', (err) => errors.push(err.message));
	return errors;
}

async function openRicochetAsGuest(page: Page): Promise<void> {
	await page.goto('/games/ricochet-breaker');
	const canvas = page.locator('.rb-stage canvas');
	const guestBtn = page.getByTestId('guest-continue-btn');
	const winner = await Promise.race([
		canvas.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'canvas' as const),
		guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
	]);
	if (winner === 'guest') {
		await guestBtn.click({ timeout: 5_000 }).catch(() => {});
	}
	await expect(canvas).toBeVisible({ timeout: 15_000 });
	await expect(page.getByTestId('rb-title-panel')).toBeVisible({ timeout: 10_000 });
}

test.describe('Ricochet Breaker (HiDPI Canvas 2D)', () => {
	test('launches from Hub, previews 1-bounce aim, fires volley, toggles 2x speed & recalls', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/');
		await expect(page.locator('a[href="/games/ricochet-breaker"]')).toBeVisible({
			timeout: 10_000
		});
		await page.locator('a[href="/games/ricochet-breaker"]').first().click();

		const guestBtn = page.getByTestId('guest-continue-btn');
		if (await guestBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
			await guestBtn.click();
		}
		await expect(page.getByTestId('rb-title-panel')).toBeVisible({ timeout: 15_000 });
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/rb-title.png` });
		}

		await page.getByTestId('rb-play-btn').click();
		await expect(page.getByTestId('rb-hud')).toBeVisible();

		const canvas = page.locator('.rb-stage canvas');
		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		const cx = box!.x + box!.width * 0.5;
		const cy = box!.y + box!.height * 0.5;

		// Drag up-right to aim (1-bounce preview) and capture screenshot
		await page.mouse.move(cx, cy);
		await page.mouse.down();
		await page.mouse.move(cx + box!.width * 0.22, cy - box!.height * 0.14);
		if (testInfo.project.name === 'chromium') {
			await page.waitForTimeout(100);
			await page.screenshot({ path: `${ARTIFACT_DIR}/rb-aiming.png` });
		}
		// Cancel by dragging below baseline -> release should NOT fire
		await page.mouse.move(cx, box!.y + box!.height * 0.99);
		await page.mouse.up();
		await expect(page.getByTestId('rb-hud-turn')).toHaveText('1');
		await expect(page.getByTestId('rb-speed-btn')).toBeHidden();

		// Real launch up-right
		await page.mouse.move(cx, cy);
		await page.mouse.down();
		await page.mouse.move(cx + box!.width * 0.16, cy - box!.height * 0.22);
		await page.mouse.up();

		await expect(page.getByTestId('rb-speed-btn')).toBeVisible({ timeout: 3_000 });
		await page.getByTestId('rb-speed-btn').click();
		await expect(page.getByTestId('rb-speed-btn')).toHaveText('Speed 2×');
		await page.waitForTimeout(350);
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/rb-firing.png` });
		}

		// Pause & Resume
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('rb-pause-panel')).toBeVisible();
		await page.getByTestId('rb-resume-btn').click();
		await expect(page.getByTestId('rb-pause-panel')).toBeHidden();

		// Recall completes turn cleanly -> Turn 2
		await page.getByTestId('rb-recall-btn').click();
		await expect(page.getByTestId('rb-hud-turn')).toHaveText('2', { timeout: 5_000 });
		expect(errors).toEqual([]);
	});

	test('renders cleanly in mobile portrait, landscape & Day mode without overflow', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await openRicochetAsGuest(page);
		await page.getByTestId('rb-play-btn').click();
		await expect(page.getByTestId('rb-hud')).toBeVisible();

		await page.setViewportSize({ width: 390, height: 844 });
		await page.waitForTimeout(200);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
		).toBe(false);

		await page.setViewportSize({ width: 844, height: 390 });
		await page.waitForTimeout(200);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
		).toBe(false);

		if (testInfo.project.name === 'chromium') {
			const dayBtn = page.getByRole('button', { name: /Day mode|Switch to Day/i }).first();
			if (await dayBtn.isVisible().catch(() => false)) await dayBtn.click();
			await page.waitForTimeout(150);
			await page.screenshot({ path: `${ARTIFACT_DIR}/rb-landscape-day.png` });
		}
		expect(errors).toEqual([]);
	});

	test('releases listeners and frames across 5x Hub SPA enter/exit cycles', async ({ page }) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/ricochet-breaker?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('rb-title-panel')).toBeVisible({ timeout: 15_000 });

		for (let cycle = 0; cycle < 5; cycle += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await expectReleased(page);
			if (cycle === 4) break;
			await page.getByTestId('play-game-ricochet-breaker').click();
			await expect(page.getByTestId('rb-title-panel')).toBeVisible({ timeout: 15_000 });
		}
		expect(errors).toEqual([]);
	});
});
