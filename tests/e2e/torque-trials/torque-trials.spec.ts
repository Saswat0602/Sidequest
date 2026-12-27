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

async function openTorqueTrialsAsGuest(page: Page): Promise<void> {
	await page.goto('/games/torque-trials');
	const guestBtn = page.getByTestId('guest-continue-btn');
	const menu = page.getByTestId('tt-menu');
	const winner = await Promise.race([
		menu.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'menu' as const),
		guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
	]);
	if (winner === 'guest') {
		await guestBtn.click({ timeout: 5_000 }).catch(() => {});
	}
	await expect(menu).toBeVisible({ timeout: 15_000 });
}

test.describe('Torque Trials (240Hz Canvas 2D Suspension Driver)', () => {
	test('launches from Hub, opens 4-rig Garage, drives Stage 1, pauses/restarts, and captures Day/Night visuals', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/');
		await expect(page.locator('a[href="/games/torque-trials"]')).toBeVisible({ timeout: 10_000 });
		await page.locator('a[href="/games/torque-trials"]').first().click();

		const guestBtn = page.getByTestId('guest-continue-btn');
		if (await guestBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
			await guestBtn.click();
		}
		await expect(page.getByTestId('tt-menu')).toBeVisible({ timeout: 15_000 });
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/tt-dashboard-night.png` });
		}

		// Verify 4-rig Star Garage
		await page.getByTestId('tt-tab-garage').click();
		await expect(page.getByTestId('tt-rig-buggy_mk1')).toBeVisible();
		await expect(page.getByTestId('tt-rig-monster_rig')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/tt-garage-night.png` });
		}

		// Toggle Day mode
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'day';
		});
		await page.getByTestId('tt-tab-stages').click();
		await expect(page.getByTestId('tt-stage-0')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/tt-dashboard-day.png` });
		}
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'night';
		});

		// Launch Stage 1 and hold Gas to drive over hill
		await page.getByTestId('tt-stage-0').click();
		await expect(page.getByTestId('tt-hud')).toBeVisible();
		await expect(page.getByTestId('tt-pedal-brake')).toBeVisible();
		await expect(page.getByTestId('tt-pedal-gas')).toBeVisible();
		await page.keyboard.down('ArrowRight');
		await page.waitForTimeout(900);
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/tt-playing-night.png` });
		}
		await page.keyboard.up('ArrowRight');

		// Pause -> Resume -> Retry
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('tt-overlay')).toBeVisible();
		await page.getByTestId('tt-resume-btn').click();
		await expect(page.getByTestId('tt-overlay')).toBeHidden();
		await page.keyboard.press('KeyR');
		await expect(page.getByTestId('tt-hud')).toBeVisible();

		expect(errors).toEqual([]);
	});

	test('survives 5 consecutive Hub exit and re-entry cycles without errors', async ({ page }) => {
		const errors = trackRuntimeErrors(page);
		for (let i = 0; i < 5; i += 1) {
			await openTorqueTrialsAsGuest(page);
			await page.getByTestId('tt-stage-1').click();
			await expect(page.getByTestId('tt-hud')).toBeVisible();
			await page.keyboard.down('ArrowRight');
			await page.waitForTimeout(180);
			await page.keyboard.up('ArrowRight');
			await page.goto('/');
			await expect(page.locator('a[href="/games/torque-trials"]')).toBeVisible();
		}
		expect(errors).toEqual([]);
	});
});
