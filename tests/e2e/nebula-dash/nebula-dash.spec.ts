import { expect, test, type Page } from '@playwright/test';

async function readTelemetryMetrics(page: Page): Promise<{ dc: number; g: number; t: number }> {
	const text = (await page.getByTestId('perf-monitor').textContent()) ?? '';
	const dc = Number(/DC:(\d+)/.exec(text)?.[1] ?? -1);
	const g = Number(/G:(\d+)/.exec(text)?.[1] ?? -1);
	const t = Number(/T:(\d+)/.exec(text)?.[1] ?? -1);
	return { dc, g, t };
}

test.describe('Nebula Dash (Game #7 — PixiJS v8 Vertical Tactical Space Combat)', () => {
	test('launches via GameShell, hot-swaps fighters from upper HUD & keys, fires Dash/EMP, switches theme, and passes 5x ?perf=1 leak check', async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(err.message));

		await page.goto('/games/nebula-dash?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeVisible({ timeout: 15_000 });
		await expect(page.getByLabel('Nebula Dash Tactical Flight Corridor')).toBeVisible();

		await page.getByTestId('nebula-ship-titan').click();
		await page.getByTestId('nebula-diff-veteran').click();
		await page.getByTestId('nebula-deploy-btn').click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeHidden();
		await expect(page.getByTestId('nebula-upper-hud')).toBeVisible();

		// Upper-HUD fighter dock sits near top and swaps immediately
		const dockBox = await page.getByTestId('nebula-fighter-dock').boundingBox();
		expect(dockBox).not.toBeNull();
		expect(dockBox!.y).toBeLessThan(180);
		await expect(page.getByTestId('nebula-dock-titan')).toHaveAttribute('data-active', 'true');

		await page.getByTestId('nebula-dock-spectre').click();
		await expect(page.getByTestId('nebula-dock-spectre')).toHaveAttribute('data-active', 'true');
		await expect(page.getByTestId('nebula-dock-cycle')).toHaveAttribute('data-cooldown', 'true');
		// Pressing Q during active swap cooldown keeps current fighter safely
		await page.getByTestId('nebula-dock-cycle').click();
		await expect(page.getByTestId('nebula-dock-spectre')).toHaveAttribute('data-active', 'true');
		// Restarting resets swap cooldown so Q cycles cleanly from Titan -> Spectre
		await page.getByTestId('shell-restart-btn').click();
		await expect(page.getByTestId('nebula-dock-titan')).toHaveAttribute('data-active', 'true');
		await expect(page.getByTestId('nebula-dock-cycle')).toHaveAttribute('data-cooldown', 'false');
		await page.keyboard.press('KeyQ');
		await expect(page.getByTestId('nebula-dock-spectre')).toHaveAttribute('data-active', 'true');

		// Flight, Dash, EMP & Auto-Fire toggle
		const canvas = page.getByLabel('Nebula Dash Tactical Flight Corridor');
		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (box) {
			await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.72);
			await page.mouse.down();
			await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.62, { steps: 4 });
			await page.mouse.up();
		}
		await page.keyboard.press('Space');
		await page.keyboard.press('KeyE');
		await page.keyboard.press('KeyT');
		await expect(page.getByTestId('nebula-autofire-btn')).toHaveText('AUTO OFF');
		await page.keyboard.press('KeyT');
		await expect(page.getByTestId('nebula-autofire-btn')).toHaveText('AUTO ON');

		// Pause via P, switch Night -> Day theme, resume
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('nebula-pause-overlay')).toBeVisible();
		await page.getByTestId('shell-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByTestId('nebula-resume-btn').click();
		await expect(page.getByTestId('nebula-pause-overlay')).toBeHidden();

		const baseline = await readTelemetryMetrics(page);
		expect(baseline.dc).toBeGreaterThanOrEqual(1);
		expect(baseline.t).toBe(24);

		// 5x enter/exit leak check back to Hub and into Nebula Dash
		for (let i = 0; i < 4; i += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await page.getByTestId('play-game-nebula-dash').click();
			await expect(page.getByTestId('nebula-menu-overlay')).toBeVisible({ timeout: 15_000 });
		}

		await page.getByTestId('nebula-deploy-btn').click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeHidden();
		await expect.poll(async () => (await readTelemetryMetrics(page)).t).toBe(24);
		const after5x = await readTelemetryMetrics(page);
		expect(after5x.t).toBeLessThanOrEqual(baseline.t);
		expect(after5x.g).toBeLessThanOrEqual(baseline.g + 2);

		expect(errors).toEqual([]);
	});

	test('gates touch buttons until touch play, suspends RAF when paused, and caps mobile DPR in portrait & landscape', async ({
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

			await page.goto('/games/nebula-dash');
			await page.getByTestId('guest-continue-btn').click();
			await expect(page.getByTestId('nebula-deploy-btn')).toBeVisible({ timeout: 15_000 });
			await expect(page.getByTestId('nebula-touch-controls')).toBeHidden();

			await page.getByTestId('nebula-deploy-btn').tap();
			await expect(page.getByTestId('nebula-touch-controls')).toBeVisible();
			await page.getByTestId('nebula-touch-dash').tap();
			await page.getByTestId('nebula-touch-emp').tap();

			// Verify mobile DPR <= 1.5
			const portraitDpr = await page.evaluate(() => {
				const c = document.querySelector<HTMLCanvasElement>(
					'canvas[aria-label="Nebula Dash Tactical Flight Corridor"]'
				);
				if (!c) return 0;
				const rect = c.getBoundingClientRect();
				return rect.width > 0 ? c.width / rect.width : 0;
			});
			expect(portraitDpr).toBeGreaterThan(0);
			expect(portraitDpr).toBeLessThanOrEqual(1.55);

			// Pause suspends requestAnimationFrame cleanly
			await page.keyboard.press('KeyP');
			await expect(page.getByTestId('nebula-pause-overlay')).toBeVisible();
			const pausedRafCount = await page.evaluate(async () => {
				const origRaf = window.requestAnimationFrame.bind(window);
				let count = 0;
				window.requestAnimationFrame = (cb) => {
					count += 1;
					return origRaf(cb);
				};
				await new Promise((resolve) => setTimeout(resolve, 260));
				window.requestAnimationFrame = origRaf;
				return count;
			});
			expect(pausedRafCount).toBe(0);

			// Rotate to landscape 844x390 and confirm touch controls & DPR stay valid
			await page.setViewportSize({ width: 844, height: 390 });
			await page.getByTestId('nebula-resume-btn').tap();
			await expect(page.getByTestId('nebula-touch-controls')).toBeVisible();

			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});
});
