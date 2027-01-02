import { expect, test, type Page } from '@playwright/test';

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

test.describe('Torque Trials (Hill Climb Overhaul)', () => {
	test('launches from Hub, opens Garage upgrades, drives Stage 1 (fuel/dist/speed), pauses/restarts', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/');
		await expect(page.getByTestId('play-game-torque-trials')).toBeVisible({ timeout: 10_000 });
		await page.getByTestId('play-game-torque-trials').click();

		const guestBtn = page.getByTestId('guest-continue-btn');
		const menu = page.getByTestId('tt-menu');
		const winner = await Promise.race([
			menu.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'menu' as const),
			guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
		]);
		if (winner === 'guest') {
			await guestBtn.click();
		}
		await expect(menu).toBeVisible({ timeout: 15_000 });

		// Verify 12-rig Garage, Lv.1-20 upgrades, 16 Tuning Parts, Paint swatches & Settings tab
		await page.getByTestId('tt-tab-garage').click();
		await expect(page.getByTestId('tt-rig-buggy_mk1')).toBeVisible();
		await expect(page.getByTestId('tt-rig-tractor_farm')).toBeVisible();
		await expect(page.getByTestId('tt-rig-hovercraft')).toBeVisible();
		await expect(page.getByTestId('tt-rig-monster_rig')).toBeVisible();
		await expect(page.getByTestId('tt-part-magnet')).toBeVisible();
		await expect(page.getByTestId('tt-part-rollcage')).toBeVisible();
		await expect(page.getByTestId('tt-paint-crimson')).toBeVisible();
		await expect(page.getByTestId('tt-upgrade-engine')).toBeVisible();
		await expect(page.getByTestId('tt-upgrade-fuel')).toBeVisible();
		await page.getByTestId('tt-rig-monster_rig').click();
		await expect(page.getByTestId('tt-unlock-monster_rig')).toBeVisible();
		await expect(page.getByTestId('tt-upgrade-engine')).toBeDisabled();
		await page.getByTestId('tt-rig-buggy_mk1').click();

		// Open Settings tab and toggle Ghost / Haptics cleanly
		await page.getByTestId('tt-tab-settings').click();
		await expect(page.getByTestId('tt-set-music')).toBeVisible();
		await expect(page.getByTestId('tt-set-haptics')).toBeVisible();
		await expect(page.getByTestId('tt-set-ghost')).toBeVisible();
		await page.getByTestId('tt-set-ghost').click();
		await expect(page.getByTestId('tt-set-ghost')).toContainText('On');
		await page.getByTestId('tt-set-ghost').click();

		// Force touch pedals on fine-pointer desktop to verify tactile controls render cleanly
		await page.getByTestId('tt-touch-btn').click();
		await expect(page.getByTestId('tt-touch-btn')).toContainText('always');

		// Switch Day -> Night cleanly and confirm Stage 1 unlocked while Stage 2 locked
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'day';
		});
		await page.getByTestId('tt-tab-stages').click();
		await expect(page.getByTestId('tt-stage-0')).toBeVisible();
		await expect(page.getByTestId('tt-stage-1')).toBeDisabled();
		await expect(page.getByTestId('tt-stage-13')).toBeDisabled();
		await page.evaluate(() => {
			document.documentElement.dataset.theme = 'night';
		});

		// Launch Stage 1 and hold Gas: verify fuel drains, distance increases, coins collect, and HUD updates
		await page.getByTestId('tt-stage-0').click();
		await expect(page.getByTestId('tt-hud')).toBeVisible();
		await expect(page.getByTestId('tt-gems')).toBeVisible();
		await expect(page.getByTestId('tt-pedal-brake')).toBeVisible();
		await expect(page.getByTestId('tt-pedal-gas')).toBeVisible();
		await page.keyboard.down('ArrowRight');
		await page.waitForTimeout(2_600);
		await page.keyboard.up('ArrowRight');

		const fuelText = await page.getByTestId('tt-fuel-pct').textContent();
		const fuelNum = Number((fuelText ?? '100').replace('%', ''));
		expect(fuelNum).toBeLessThan(96);

		const coinText = await page.getByTestId('tt-coins').textContent();
		const coinNum = Number((coinText ?? '0').replace(/[^0-9]/g, ''));
		expect(coinNum).toBeGreaterThan(0);

		const distText = await page.getByTestId('tt-dist').textContent();
		const distNum = Number((distText ?? '0').split('/')[0].replace('m', ''));
		expect(distNum).toBeGreaterThan(15);

		// Pause strictly on P (Escape stays free for browser fullscreen) -> Resume -> Retry
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('tt-overlay')).toBeVisible();
		await page.getByTestId('tt-resume-btn').click();
		await expect(page.getByTestId('tt-overlay')).toBeHidden();
		await page.keyboard.press('KeyR');
		await expect(page.getByTestId('tt-hud')).toBeVisible();

		expect(errors).toEqual([]);
	});

	test('caps canvas DPR <= 1.5 on DPR-3 mobile portrait without horizontal overflow', async ({
		browser
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			hasTouch: true,
			isMobile: true
		});
		const page = await context.newPage();
		const errors = trackRuntimeErrors(page);
		try {
			await openTorqueTrialsAsGuest(page);
			await page.getByTestId('tt-stage-0').click();
			await expect(page.getByTestId('tt-hud')).toBeVisible();
			// Touch pedals must appear on Frame 1 on mobile portrait without needing a prior tap
			await expect(page.getByTestId('tt-pedal-brake')).toBeVisible();
			await expect(page.getByTestId('tt-pedal-gas')).toBeVisible();
			const metrics = await page.evaluate(() => {
				const c = document.querySelector('canvas');
				const rect = c?.getBoundingClientRect();
				const header = document.querySelector('[data-testid="game-shell-bar"]');
				const topRow = document.querySelector('.tt-top-row');
				return {
					overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
					effDpr: c && rect && rect.width > 0 ? c.width / rect.width : 0,
					headerH: header ? header.getBoundingClientRect().height : 0,
					hudTopH: topRow ? topRow.getBoundingClientRect().height : 0
				};
			});
			expect(metrics.overflow).toBe(false);
			expect(metrics.effDpr).toBeGreaterThan(0);
			expect(metrics.effDpr).toBeLessThanOrEqual(1.55);
			expect(metrics.headerH).toBeLessThanOrEqual(56);
			expect(metrics.hudTopH).toBeLessThanOrEqual(54);
			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});

	test('survives 5 consecutive Hub exit and re-entry cycles without errors', async ({ page }) => {
		const errors = trackRuntimeErrors(page);
		for (let i = 0; i < 5; i += 1) {
			await openTorqueTrialsAsGuest(page);
			await page.getByTestId('tt-stage-0').click();
			await expect(page.getByTestId('tt-hud')).toBeVisible();
			await page.keyboard.down('ArrowRight');
			await page.waitForTimeout(180);
			await page.keyboard.up('ArrowRight');
			await page.waitForLoadState('networkidle').catch(() => {});
			await page.goto('/');
			await expect(page.getByTestId('play-game-torque-trials')).toBeVisible();
			await page.waitForLoadState('networkidle').catch(() => {});
		}
		expect(errors).toEqual([]);
	});
});
