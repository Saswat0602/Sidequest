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

async function openStackTowerAsGuest(page: Page): Promise<void> {
	await page.goto('/games/stack-tower');
	const canvas = page.locator('.st-stage canvas');
	const guestBtn = page.getByTestId('guest-continue-btn');
	const winner = await Promise.race([
		canvas.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'canvas' as const),
		guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
	]);
	if (winner === 'guest') {
		await guestBtn.click({ timeout: 5_000 }).catch(() => {});
	}
	await expect(canvas).toBeVisible({ timeout: 15_000 });
	await expect(page.getByTestId('st-title-panel')).toBeVisible({ timeout: 10_000 });
}

test.describe('Stack Tower 3D (Vanilla Three.js Isometric)', () => {
	test('launches from Hub, switches palette mood, plays Classic, pauses & retries', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/');
		await expect(page.locator('a[href="/games/stack-tower"]')).toBeVisible({ timeout: 10_000 });
		await page.locator('a[href="/games/stack-tower"]').first().click();

		const guestBtn = page.getByTestId('guest-continue-btn');
		if (await guestBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
			await guestBtn.click();
		}
		await expect(page.getByTestId('st-title-panel')).toBeVisible({ timeout: 15_000 });
		await page.getByTestId('st-palette-harbor').click();

		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/st-title.png` });
		}

		await page.getByTestId('st-play-btn').click();
		await expect(page.getByTestId('st-hud')).toBeVisible();

		// Drop several slabs timed near center (~1.25s from spawn edge -4.2 at 3.3 u/s)
		await page.waitForTimeout(1150);
		await page.keyboard.press('Space');
		await page.waitForTimeout(1050);
		await page.keyboard.press('Space');

		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/st-playing.png` });
		}

		const heightText = (await page.getByTestId('st-hud-height').textContent()) ?? '0';
		expect(Number.parseInt(heightText, 10)).toBeGreaterThanOrEqual(1);

		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('st-pause-panel')).toBeVisible();
		await page.getByTestId('st-resume-btn').click();
		await expect(page.getByTestId('st-pause-panel')).toBeHidden();

		// Immediate rapid drops force a miss -> Game Over reveal
		await page.keyboard.press('Space');
		await page.keyboard.press('Space');
		await page.keyboard.press('Space');
		await expect(page.getByTestId('st-gameover-panel')).toBeVisible({ timeout: 5_000 });

		if (testInfo.project.name === 'chromium') {
			await page.waitForTimeout(450);
			await page.screenshot({ path: `${ARTIFACT_DIR}/st-gameover.png` });
		}

		await page.getByTestId('st-retry-btn').click();
		await expect(page.getByTestId('st-hud-height')).toHaveText('0');
		expect(errors).toEqual([]);
	});

	test('supports Rush 60s mode and renders cleanly on mobile portrait & landscape', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await openStackTowerAsGuest(page);
		await page.getByTestId('st-mode-rush').click();
		await page.getByTestId('st-play-btn').click();
		await expect(page.getByTestId('st-hud-timer')).toBeVisible();
		await expect
			.poll(
				async () =>
					Number.parseInt((await page.getByTestId('st-hud-timer').textContent()) ?? '60', 10),
				{ timeout: 5_000 }
			)
			.toBeLessThanOrEqual(59);

		await page.setViewportSize({ width: 390, height: 844 });
		await page.waitForTimeout(200);
		const portraitOverflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth + 1
		);
		expect(portraitOverflow).toBe(false);

		await page.setViewportSize({ width: 844, height: 390 });
		await page.waitForTimeout(200);
		const landscapeOverflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth + 1
		);
		expect(landscapeOverflow).toBe(false);
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/st-landscape.png` });
		}
		expect(errors).toEqual([]);
	});

	test('releases WebGL, listeners, and frames across 5x Hub SPA enter/exit cycles', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/stack-tower?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('st-title-panel')).toBeVisible({ timeout: 15_000 });

		for (let cycle = 0; cycle < 5; cycle += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await expectReleased(page);
			if (cycle === 4) break;
			await page.getByTestId('play-game-stack-tower').click();
			await expect(page.getByTestId('st-title-panel')).toBeVisible({ timeout: 15_000 });
		}
		expect(errors).toEqual([]);
	});
});
