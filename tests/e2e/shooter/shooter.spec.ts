import { expect, test } from '@playwright/test';
import { checkHubCycles } from '../runtime-resources.js';

test.describe('Shooter (Game #6 — PixiJS v8 Pure-TS Tactical Wave Arena)', () => {
	test('launches via GameShell, swaps weapons, fires, reloads, toggles theme cleanly, and passes 5x ?perf=1 leak check', async ({
		page
	}, testInfo) => {
		const tag = testInfo.project.name;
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
		await expect(page.getByTestId('shooter-mode-auto')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('shooter-mode-manual')).toHaveAttribute('aria-pressed', 'false');
		await page.screenshot({ path: `test-results/shooter-qa/${tag}-menu-night.png` });
		await page.getByTestId('shooter-open-arsenal').click();
		await expect(page.getByTestId('shooter-arsenal-modal')).toBeVisible();
		await page.getByTestId('shooter-arsenal-card-minigun').click();
		await page.screenshot({ path: `test-results/shooter-qa/${tag}-arsenal-night.png` });
		await page.getByTestId('shooter-arsenal-close').click();
		await page.getByTestId('shooter-open-armory').click();
		await expect(page.getByTestId('shooter-armory-modal')).toBeVisible();
		await page.screenshot({ path: `test-results/shooter-qa/${tag}-armory-night.png` });
		await page.getByTestId('shooter-armory-close').click();
		await page.getByTestId('shooter-mode-manual').click();
		await expect(page.getByTestId('shooter-mode-manual')).toHaveAttribute('aria-pressed', 'true');
		await page.getByTestId('shooter-start-btn').click();
		await expect(page.getByTestId('shooter-menu')).toHaveCount(0);
		await expect(page.getByTestId('shooter-ammo')).toContainText('Shotgun');
		await expect(page.getByTestId('shooter-fire-mode-btn')).toHaveText('Manual T');
		await page.keyboard.press('KeyT');
		await expect(page.getByTestId('shooter-fire-mode-btn')).toHaveText('Auto T');
		await expect(page.getByTestId('shooter-fire-mode-btn')).toHaveAttribute('aria-pressed', 'true');
		await page.getByTestId('shooter-fire-mode-btn').click();
		await expect(page.getByTestId('shooter-fire-mode-btn')).toHaveText('Manual T');

		// Bottom-center tactical weapon & gadget dock with zero GPU backdrop-blur on active HUD
		const barBox = await page.getByTestId('shooter-weapon-bar').boundingBox();
		expect(barBox).not.toBeNull();
		expect(barBox!.y).toBeGreaterThan(500);
		const perfBox = await page.getByTestId('perf-monitor').boundingBox();
		expect(perfBox).not.toBeNull();
		const overlapsPerf =
			barBox!.x < perfBox!.x + perfBox!.width &&
			barBox!.x + barBox!.width > perfBox!.x &&
			barBox!.y < perfBox!.y + perfBox!.height &&
			barBox!.y + barBox!.height > perfBox!.y;
		expect(overlapsPerf).toBe(false);
		const blurCount = await page.evaluate(
			() =>
				document.querySelectorAll(
					'[data-testid="shooter-hud-bar"] [class*="backdrop-blur"], [data-testid="shooter-weapon-bar"][class*="backdrop-blur"], [data-testid="shooter-weapon-bar"] [class*="backdrop-blur"]'
				).length
		);
		expect(blurCount).toBe(0);

		await page.getByTestId('shooter-grenade-btn').click();
		await expect(page.getByTestId('shooter-grenade-btn')).toHaveText(/G [1-8]s/);
		await page.getByTestId('shooter-weapon-slot-smg').click();
		await expect(page.getByTestId('shooter-ammo')).toContainText('SMG 30/');
		await page.getByTestId('shooter-quick-swap-btn').click();
		await expect(page.getByTestId('shooter-ammo')).toContainText('Shotgun');
		await page.keyboard.press('Digit4');
		await expect(page.getByTestId('shooter-weapon-slot-railgun')).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await page.keyboard.press('KeyQ');
		await expect(page.getByTestId('shooter-weapon-slot-pistol')).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await page.getByLabel('Shooter Tactical Arena').hover();
		await page.mouse.wheel(0, 100);
		await expect(page.getByTestId('shooter-weapon-slot-smg')).toHaveAttribute(
			'aria-pressed',
			'true'
		);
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
		await page.screenshot({ path: `test-results/shooter-qa/${tag}-combat-night.png` });

		// Pause via P, switch Night -> Day theme cleanly, resume
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('shooter-pause-modal')).toBeVisible();
		await page.getByTestId('shell-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByTestId('shooter-resume-btn').click();
		await expect(page.getByTestId('shooter-pause-modal')).toHaveCount(0);
		await expect(page.getByTestId('shooter-weapon-slot-smg')).toHaveText(/SMG\s*30$/);
		await page.screenshot({ path: `test-results/shooter-qa/${tag}-combat-day.png` });

		await checkHubCycles(page, 'shooter', 'shooter-menu');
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

			// Real touch tap launches gameplay and reveals dual touch sticks + Grenade button
			await page.getByTestId('shooter-start-btn').tap();
			await expect(page.getByTestId('shooter-touch-controls')).toBeVisible();
			await expect(page.getByTestId('shooter-touch-grenade')).toBeVisible();
			// Verify mobile portrait action strip and weapon dock do not overlap
			const dockBox = await page.getByTestId('shooter-weapon-bar').boundingBox();
			const grenBox = await page.getByTestId('shooter-touch-grenade').boundingBox();
			expect(dockBox).not.toBeNull();
			expect(grenBox).not.toBeNull();
			expect(dockBox!.y + dockBox!.height).toBeLessThanOrEqual(grenBox!.y + 2);
			await page.screenshot({ path: 'test-results/shooter-qa/mobile-portrait.png' });
			await page.getByTestId('shooter-weapon-slot-railgun').tap();
			await expect(page.getByTestId('shooter-ammo')).toContainText('Railgun');
			await page.getByTestId('shooter-weapon-slot-pistol').tap();
			await expect(page.getByTestId('shooter-ammo')).toContainText('Pistol');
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
			await page.screenshot({ path: 'test-results/shooter-qa/mobile-landscape.png' });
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

for (const [id, name] of [
	['reactor', 'Reactor Hall'],
	['courtyard', 'Courtyard']
]) {
	test('deploys from the Hub into ' + name, async ({ page }) => {
		await page.goto('/');
		await page.getByTestId('play-game-shooter').click();
		await page.getByTestId('guest-continue-btn').click();
		await page.getByTestId('shooter-arena-' + id).click();
		await page.getByTestId('shooter-start-btn').click();
		await expect(page.getByTestId('shooter-wave')).toContainText(name + ' · Wave 1');
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('shooter-pause-modal')).toBeVisible();
	});
}
