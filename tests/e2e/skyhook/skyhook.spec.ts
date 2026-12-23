import { expect, test } from '@playwright/test';
import { checkHubCycles } from '../runtime-resources.js';

test.describe('Skyhook (Game #4 — PixiJS v8 + Rapier2D WASM imperative lifecycle)', () => {
	test('loads via GameShell, runs Rapier2D rope physics via keyboard, toggles theme cleanly, and respects 0-leak 5x cycling', async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => {
			errors.push(err.message);
		});

		await page.goto('/games/skyhook?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('skyhook-menu')).toBeVisible({ timeout: 15_000 });
		await expect(page.getByLabel('Skyhook Physics Arena')).toBeVisible();

		await page.getByTestId('skyhook-course-clockwork-viaduct').click();
		await page.getByTestId('skyhook-start-btn').click();
		await expect(page.getByTestId('skyhook-menu')).toHaveCount(0);

		// Grapple briefly and verify live simulation + Pixi/Rapier telemetry before hazard window
		await page.keyboard.down('Space');
		await expect
			.poll(async () => (await page.getByTestId('skyhook-timer').textContent()) ?? '--.--s')
			.not.toBe('--.--s');
		const updates = await page.getByTestId('skyhook-timer').evaluate(async (timer) => {
			let count = 0;
			const observer = new MutationObserver((records) => {
				count += records.length;
			});
			observer.observe(timer, { childList: true });
			const start = performance.now();
			await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
			observer.disconnect();
			return { count, elapsedMs: performance.now() - start };
		});
		expect(updates.count).toBeGreaterThan(0);
		expect(updates.count).toBeLessThanOrEqual(Math.ceil(updates.elapsedMs / 48) + 1);
		await page.keyboard.up('Space');

		// Pause cleanly via P shortcut while airborne
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('skyhook-pause-modal')).toBeVisible();

		// Switch theme Night -> Day while paused without console/WebGL errors
		await page.getByTestId('shell-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');

		await page.getByTestId('skyhook-resume-btn').click();
		await expect(page.getByTestId('skyhook-pause-modal')).toHaveCount(0);

		await checkHubCycles(page, 'skyhook', 'skyhook-menu');
		expect(errors).toEqual([]);
	});

	test('supports mobile 390x844 touch-and-hold grapple with capped DPR and zero overflow', async ({
		browser
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			hasTouch: true,
			isMobile: true,
			deviceScaleFactor: 3
		});
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(err.message));

		await page.goto('/games/skyhook');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('skyhook-start-btn')).toBeVisible({ timeout: 15_000 });

		const layoutCheck = await page.evaluate(() => {
			const canvas = document.querySelector('canvas');
			const rect = canvas?.getBoundingClientRect();
			return {
				scrollWidth: document.documentElement.scrollWidth,
				innerWidth: window.innerWidth,
				canvasWidthPx: canvas?.width ?? 0,
				clientWidth: rect?.width ?? 0
			};
		});
		expect(layoutCheck.scrollWidth).toBeLessThanOrEqual(layoutCheck.innerWidth + 1);
		if (layoutCheck.clientWidth > 0) {
			const effectiveDpr = layoutCheck.canvasWidthPx / layoutCheck.clientWidth;
			expect(effectiveDpr).toBeLessThanOrEqual(1.65);
		}

		await page.getByTestId('skyhook-start-btn').click();
		const arena = page.getByLabel('Skyhook Physics Arena');
		const box = await arena.boundingBox();
		if (box) {
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await page.mouse.down();
			await expect
				.poll(async () => (await page.getByTestId('skyhook-timer').textContent()) ?? '--.--s')
				.not.toBe('--.--s');
			await page.mouse.up();
		}

		expect(errors).toEqual([]);
		await context.close();
	});
});
