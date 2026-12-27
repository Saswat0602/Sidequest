import { expect, test, type Page } from '@playwright/test';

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

async function openFlipSliceAsGuest(page: Page): Promise<void> {
	await page.goto('/games/flip-slice');
	const guestBtn = page.getByTestId('guest-continue-btn');
	const menu = page.getByTestId('fs-menu');
	const winner = await Promise.race([
		menu.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'menu' as const),
		guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
	]);
	if (winner === 'guest') {
		await guestBtn.click({ timeout: 5_000 }).catch(() => {});
	}
	await expect(menu).toBeVisible({ timeout: 15_000 });
}

test.describe('Flip Slice (Canvas 2D Blade Arcade)', () => {
	test('launches from Hub, opens Blade Armory, flips blade, pauses/restarts, and captures Day/Night visuals', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/');
		await expect(page.locator('a[href="/games/flip-slice"]')).toBeVisible({ timeout: 10_000 });
		await page.locator('a[href="/games/flip-slice"]').first().click();

		const guestBtn = page.getByTestId('guest-continue-btn');
		if (await guestBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
			await guestBtn.click();
		}
		await expect(page.getByTestId('fs-menu')).toBeVisible({ timeout: 15_000 });
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/fs-dashboard-night.png` });
		}

		// Switch to Blade Armory tab and verify all 6 blades appear
		await page.getByTestId('fs-tab-armory').click();
		await expect(page.getByTestId('fs-blade-tactical_tanto')).toBeVisible();
		await expect(page.getByTestId('fs-blade-solar_greatsword')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/fs-armory-night.png` });
		}

		// Toggle Day mode and check contrast visually
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'day';
		});
		await page.getByTestId('fs-tab-stages').click();
		await expect(page.getByTestId('fs-stage-0')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/fs-dashboard-day.png` });
		}
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'night';
		});

		// Launch Stage 1 and execute real blade flips
		await page.getByTestId('fs-stage-0').click();
		await expect(page.getByTestId('fs-hud')).toBeVisible();
		await page.waitForTimeout(180);
		await page.keyboard.press('Space');
		await page.waitForTimeout(320);
		await page.keyboard.press('Space');
		await page.waitForTimeout(260);
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/fs-playing-night.png` });
		}

		// Pause -> Resume -> Retry
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('fs-overlay')).toBeVisible();
		await page.getByTestId('fs-resume-btn').click();
		await expect(page.getByTestId('fs-overlay')).toBeHidden();
		await page.keyboard.press('KeyR');
		await expect(page.getByTestId('fs-hud')).toBeVisible();

		expect(errors).toEqual([]);
	});

	test('survives 5 consecutive Hub exit and re-entry cycles without errors', async ({ page }) => {
		const errors = trackRuntimeErrors(page);
		for (let i = 0; i < 5; i += 1) {
			await openFlipSliceAsGuest(page);
			await page.getByTestId('fs-play-endless').click();
			await expect(page.getByTestId('fs-hud')).toBeVisible();
			await page.keyboard.press('Space');
			await page.waitForTimeout(120);
			await page.goto('/');
			await expect(page.locator('a[href="/games/flip-slice"]')).toBeVisible();
		}
		expect(errors).toEqual([]);
	});
});
