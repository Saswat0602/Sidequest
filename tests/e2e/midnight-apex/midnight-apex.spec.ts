import { expect, test, type Page } from '@playwright/test';

const ARTIFACT_DIR =
	'/Users/saswatranjan/.gemini/antigravity/brain/99a4f77f-8d0f-453d-8d32-ffcf46df9144';
const OG_IMAGE_PATH = 'static/og/midnight-apex.png';

function trackRuntimeErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') {
			const text = msg.text();
			if (!text.includes('webglcontextlost')) errors.push(text);
		}
	});
	page.on('pageerror', (err) => errors.push(err.message));
	page.on('response', (res) => {
		if (res.status() === 404 && res.url().includes('/models/cars/')) {
			errors.push(`404 on model asset: ${res.url()}`);
		}
	});
	return errors;
}

async function openMidnightApexAsGuest(page: Page): Promise<void> {
	await page.goto('/games/midnight-apex?perf=1');
	const guestBtn = page.getByTestId('guest-continue-btn');
	const dashboard = page.locator('.ma-dashboard');
	const winner = await Promise.race([
		dashboard.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'dash' as const),
		guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
	]);
	if (winner === 'guest') {
		await guestBtn.click({ timeout: 5_000 }).catch(() => {});
	}
	await expect(dashboard).toBeVisible({ timeout: 15_000 });
}

test.describe('Midnight Apex 3D (Three.js Cyberpunk Street Pursuit)', () => {
	test('launches from Hub, filters 43-car Garage (incl. F1 & search), races with zero 404s, and captures Day/Night/OG visuals', async ({
		page
	}, testInfo) => {
		const errors = trackRuntimeErrors(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await page.goto('/');
		await expect(page.locator('a[href="/games/midnight-apex"]')).toBeVisible({ timeout: 10_000 });
		await page.locator('a[href="/games/midnight-apex"]').first().click();

		const guestBtn = page.getByTestId('guest-continue-btn');
		if (await guestBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
			await guestBtn.click();
		}
		await expect(page.locator('.ma-dashboard')).toBeVisible({ timeout: 15_000 });
		await page.waitForTimeout(500);

		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-showroom-night.png` });
		}

		// Garage (43 cars, single WebGL canvas)
		await page.getByRole('button', { name: 'Garage (43)' }).click();
		await expect(page.locator('canvas')).toHaveCount(1);
		await expect(page.getByText('GT-R R35')).toBeVisible();
		await expect(page.getByText('RB F1')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-garage-night.png` });
		}

		// Class filter: F1
		await page.getByRole('button', { name: 'F1', exact: true }).click();
		await expect(page.getByText('SF-24 F1')).toBeVisible();
		await expect(page.getByText('GT-R R35')).toBeHidden();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-garage-f1-night.png` });
		}

		// Class filter: S+ and brand search
		await page.getByRole('button', { name: 'S+', exact: true }).click();
		await expect(page.getByText('JESKO')).toBeVisible();
		await page.getByRole('button', { name: 'ALL', exact: true }).click();
		await page.getByLabel('Search cars').fill('Porsche');
		await expect(page.getByText('911 GT3')).toBeVisible();
		await page.getByLabel('Search cars').fill('zz_nonexistent_model');
		await expect(page.getByText('No cars match this filter.')).toBeVisible();
		await page.getByLabel('Search cars').fill('');

		// Tuning (8 cards)
		await page.getByRole('button', { name: 'Tuning (8)' }).click();
		await expect(page.getByText('Twin-Turbo V12')).toBeVisible();
		await expect(page.getByText('Apex Overclock Chip')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-tuning-night.png` });
		}

		// Records & Settings
		await page.getByRole('button', { name: 'Records' }).click();
		await expect(page.getByText('Default Camera')).toBeVisible();
		await expect(page.getByText('/43 CARS')).toBeVisible();

		// Showroom Day Mode check
		await page.getByRole('button', { name: 'Showroom' }).click();
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'day';
		});
		await page.waitForTimeout(200);
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-showroom-day.png` });
		}
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'night';
		});

		// Launch Stage 1 and race with Nitro + Steer in Chase cam (also capture 1200x630 OG hero shot)
		await page.getByRole('button', { name: 'Launch Run' }).first().click();
		await expect(page.locator('.ma-hud')).toBeVisible();
		await page.keyboard.down('Space');
		await page.keyboard.down('ArrowRight');
		await page.waitForTimeout(850);
		await page.keyboard.up('ArrowRight');
		if (testInfo.project.name === 'chromium') {
			await page.setViewportSize({ width: 1200, height: 630 });
			await page.waitForTimeout(200);
			await page.screenshot({ path: OG_IMAGE_PATH });
			await page.setViewportSize({ width: 1280, height: 720 });
			await page.waitForTimeout(150);
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-playing-night.png` });
		}
		await page.keyboard.press('KeyC');
		await page.waitForTimeout(250);
		await page.keyboard.up('Space');

		// Pause -> Resume -> Restart
		await page.keyboard.press('KeyP');
		await expect(page.getByText('PURSUIT PAUSED')).toBeVisible();
		await page.getByRole('button', { name: 'Resume', exact: true }).click();
		await expect(page.getByText('PURSUIT PAUSED')).toBeHidden();
		await page.keyboard.press('KeyR');
		await expect(page.locator('.ma-hud')).toBeVisible();

		// Mobile touch layout verification
		await page.setViewportSize({ width: 390, height: 844 });
		await page.waitForTimeout(250);
		await expect(page.locator('.ma-touch-bar')).toBeVisible();
		if (testInfo.project.name === 'chromium') {
			await page.screenshot({ path: `${ARTIFACT_DIR}/ma-mobile-night.png` });
		}
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth + 1
		);
		expect(overflow).toBe(false);

		expect(errors).toEqual([]);
	});

	test('survives 5 consecutive Hub exit and re-entry cycles without console or WebGL errors', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		for (let i = 0; i < 5; i += 1) {
			await openMidnightApexAsGuest(page);
			await page.getByRole('button', { name: 'PLAY ENDLESS' }).click();
			await expect(page.locator('.ma-hud')).toBeVisible();
			await page.keyboard.down('Space');
			await page.waitForTimeout(180);
			await page.keyboard.up('Space');
			await page.goto('/');
			await expect(page.locator('a[href="/games/midnight-apex"]')).toBeVisible();
		}
		expect(errors).toEqual([]);
	});
});
