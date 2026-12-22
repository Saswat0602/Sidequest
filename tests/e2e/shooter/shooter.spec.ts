import { expect, test, type Page } from '@playwright/test';

async function readTelemetryMetrics(page: Page): Promise<{ dc: number; g: number; t: number }> {
	const text = (await page.getByTestId('perf-monitor').textContent()) ?? '';
	const dc = Number(/DC:(\d+)/.exec(text)?.[1] ?? -1);
	const g = Number(/G:(\d+)/.exec(text)?.[1] ?? -1);
	const t = Number(/T:(\d+)/.exec(text)?.[1] ?? -1);
	return { dc, g, t };
}

test.describe('Shooter (Game #6 — PixiJS v8 Pure-TS Tactical Wave Arena)', () => {
	test('launches via GameShell, swaps weapons, fires, reloads, toggles theme cleanly, and passes 5x ?perf=1 leak check', async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(err.message));

		await page.goto('/games/shooter?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('shooter-menu')).toBeVisible({ timeout: 15_000 });
		await expect(page.getByLabel('Shooter Tactical Arena')).toBeVisible();

		await page.getByTestId('shooter-arena-foundry').click();
		await page.getByTestId('shooter-menu-weapon-shotgun').click();
		await page.getByTestId('shooter-start-btn').click();
		await expect(page.getByTestId('shooter-menu')).toHaveCount(0);
		await expect(page.getByTestId('shooter-ammo')).toContainText('Shotgun');

		// Weapon bar sits cleanly in upper tactical HUD (not buried at the bottom) & switches immediately
		const barBox = await page.getByTestId('shooter-weapon-bar').boundingBox();
		expect(barBox).not.toBeNull();
		expect(barBox!.y).toBeLessThan(260);
		await page.getByTestId('shooter-weapon-slot-smg').click();
		await expect(page.getByTestId('shooter-ammo')).toContainText('SMG 30/');
		await page.getByTestId('shooter-quick-swap-btn').click();
		await expect(page.getByTestId('shooter-ammo')).toContainText('Shotgun');
		await page.keyboard.press('Digit2');
		await expect(page.getByTestId('shooter-ammo')).toContainText('SMG 30/');
		const box = await page.getByLabel('Shooter Tactical Arena').boundingBox();
		expect(box).not.toBeNull();
		if (box) {
			await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.35);
			await page.mouse.down();
			await expect
				.poll(async () => (await page.getByTestId('shooter-ammo').textContent()) ?? '')
				.not.toContain('SMG 30/');
			await page.mouse.up();
		}
		await page.keyboard.press('Space');
		await page.keyboard.press('KeyE');
		await expect(page.getByTestId('shooter-ammo')).toContainText('Reloading');

		// Pause via P, switch Night -> Day theme cleanly, resume
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('shooter-pause-modal')).toBeVisible();
		await page.getByTestId('shell-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByTestId('shooter-resume-btn').click();
		await expect(page.getByTestId('shooter-pause-modal')).toHaveCount(0);
		await expect(page.getByTestId('shooter-weapon-slot-smg')).toHaveText(/SMG\s*30$/);

		const baseline = await readTelemetryMetrics(page);
		expect(baseline.dc).toBeGreaterThanOrEqual(1);
		expect(baseline.g).toBeGreaterThanOrEqual(1);

		// 5x enter/exit leak check back to Hub and into Shooter
		for (let i = 0; i < 4; i += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await page.getByTestId('play-game-shooter').click();
			await expect(page.getByTestId('shooter-menu')).toBeVisible({ timeout: 15_000 });
		}

		await page.getByTestId('shooter-start-btn').click();
		await expect(page.getByTestId('shooter-menu')).toHaveCount(0);
		await expect.poll(async () => (await readTelemetryMetrics(page)).g).toBeGreaterThanOrEqual(1);
		const after5x = await readTelemetryMetrics(page);
		expect(after5x.dc).toBeLessThanOrEqual(baseline.dc);
		expect(after5x.t).toBeLessThanOrEqual(baseline.t);
		expect(after5x.g).toBeLessThanOrEqual(baseline.g + 2);

		expect(errors).toEqual([]);
	});

	test('gates touch dual-sticks until touch play starts, suspends RAF when paused, and caps mobile DPR in portrait & landscape', async ({
		browser
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			hasTouch: true,
			isMobile: true,
			deviceScaleFactor: 3
		});
		try {
			const page = await context.newPage();
			const errors: string[] = [];
			page.on('console', (msg) => {
				if (msg.type() === 'error') errors.push(msg.text());
			});
			page.on('pageerror', (err) => errors.push(err.message));

			await page.goto('/games/shooter');
			await page.getByTestId('guest-continue-btn').click();
			await expect(page.getByTestId('shooter-start-btn')).toBeVisible({ timeout: 15_000 });
			await expect(page.getByTestId('shooter-touch-controls')).toBeHidden();

			// Real touch tap launches gameplay and reveals dual touch sticks
			await page.getByTestId('shooter-start-btn').tap();
			await expect(page.getByTestId('shooter-touch-controls')).toBeVisible();
			await page.getByTestId('shooter-touch-swap').tap();
			await expect(page.getByTestId('shooter-ammo')).toContainText('SMG');

			// Pause suspends requestAnimationFrame cleanly
			await page.keyboard.press('KeyP');
			await expect(page.getByTestId('shooter-pause-modal')).toBeVisible();
			const pausedRafCount = await page.evaluate(async () => {
				const origRaf = window.requestAnimationFrame.bind(window);
				let count = 0;
				window.requestAnimationFrame = (cb) => {
					count += 1;
					return origRaf(cb);
				};
				await new Promise((resolve) => setTimeout(resolve, 140));
				window.requestAnimationFrame = origRaf;
				return count;
			});
			expect(pausedRafCount).toBe(0);
			await page.getByTestId('shooter-resume-btn').tap();
			await expect(page.getByTestId('shooter-pause-modal')).toHaveCount(0);

			const readViewportMetrics = () =>
				page.evaluate(() => {
					const canvas = document.querySelector('canvas');
					const rect = canvas?.getBoundingClientRect();
					return {
						scrollWidth: document.documentElement.scrollWidth,
						innerWidth: window.innerWidth,
						canvasWidthPx: canvas?.width ?? 0,
						clientWidth: rect?.width ?? 0
					};
				});

			const portrait = await readViewportMetrics();
			expect(portrait.scrollWidth).toBeLessThanOrEqual(portrait.innerWidth + 1);
			if (portrait.clientWidth > 0) {
				expect(portrait.canvasWidthPx / portrait.clientWidth).toBeLessThanOrEqual(1.65);
			}

			await page.setViewportSize({ width: 844, height: 390 });
			await expect(page.getByTestId('shooter-touch-controls')).toBeVisible();
			const landscape = await readViewportMetrics();
			expect(landscape.scrollWidth).toBeLessThanOrEqual(landscape.innerWidth + 1);
			if (landscape.clientWidth > 0) {
				expect(landscape.canvasWidthPx / landscape.clientWidth).toBeLessThanOrEqual(1.65);
			}

			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});
});
