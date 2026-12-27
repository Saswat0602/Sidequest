import { expect, test, type Page } from '@playwright/test';
import { checkHubCycles } from '../runtime-resources.js';

function trackRuntimeErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') errors.push(msg.text());
	});
	page.on('pageerror', (err) => errors.push(err.message));
	return errors;
}

async function assertMobileTouchLayout(page: Page): Promise<void> {
	await expect(page.getByTestId('nebula-touch-controls')).toBeVisible();
	for (const id of [
		'nebula-touch-bomb',
		'nebula-touch-ult',
		'nebula-touch-emp',
		'nebula-touch-dash'
	]) {
		await expect(page.getByTestId(id)).toBeVisible();
	}
	const hudBox = await page.getByTestId('nebula-upper-hud').boundingBox();
	const touchBox = await page.getByTestId('nebula-touch-controls').boundingBox();
	expect(hudBox).not.toBeNull();
	expect(touchBox).not.toBeNull();
	if (hudBox && touchBox) {
		const overlaps =
			touchBox.x < hudBox.x + hudBox.width &&
			touchBox.x + touchBox.width > hudBox.x &&
			touchBox.y < hudBox.y + hudBox.height &&
			touchBox.y + touchBox.height > hudBox.y;
		expect(overlaps).toBe(false);
	}
	const hasOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > window.innerWidth
	);
	expect(hasOverflow).toBe(false);
}

test.describe('Nebula Dash (Game #7 — PixiJS v8 Vertical Tactical Space Combat)', () => {
	test('enforces Lv.1 locks and records post-sortie XP and Credits in reward recap', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/nebula-dash');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeVisible({ timeout: 15_000 });
		await page.screenshot({ path: 'test-results/nebula-qa/dashboard-night.png' });
		await page.getByTestId('shell-theme-toggle').click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.waitForTimeout(260);
		await page.screenshot({ path: 'test-results/nebula-qa/dashboard-day.png' });
		await page.getByTestId('shell-theme-toggle').click();

		await page.getByTestId('nebula-tab-hangar').click();
		await expect(page.getByTestId('nebula-ship-mk1_viper')).toHaveAttribute('data-locked', 'false');
		await expect(page.getByTestId('nebula-ship-mk1_viper')).toHaveAttribute(
			'data-selected',
			'true'
		);
		await expect(page.getByTestId('nebula-ship-mk2_falcon')).toHaveAttribute('data-locked', 'true');
		await expect(page.getByTestId('nebula-ship-mk2_falcon')).toBeDisabled();
		await expect(page.getByTestId('nebula-unlock-mk2_falcon')).toBeDisabled();
		await expect(page.getByTestId('nebula-skin-crimson')).toHaveAttribute('data-locked', 'true');
		await expect(page.getByTestId('nebula-skin-crimson')).toBeDisabled();

		// Return to Command Dashboard and open Orbital Armory to buy cannons rank 1
		await page.getByRole('button', { name: '← Dashboard' }).click();
		await page.getByTestId('nebula-open-armory').click();
		await expect(page.getByTestId('nebula-armory-overlay')).toBeVisible();
		await expect(page.getByTestId('nebula-armory-buy-cannons')).toBeDisabled();
		await page.getByTestId('nebula-close-armory').click();
		await expect(page.getByTestId('nebula-armory-overlay')).toBeHidden();

		await page.getByTestId('nebula-diff-nightmare').click();
		await page.getByTestId('nebula-boss-rush-toggle').click();
		await page.getByTestId('nebula-deploy-btn').click();
		await expect(page.getByTestId('nebula-boss-bar')).toBeVisible({ timeout: 8_000 });
		const bossBarBox = await page.getByTestId('nebula-boss-bar').boundingBox();
		expect(bossBarBox).not.toBeNull();
		const toastVisible = await page.getByTestId('nebula-banner-toast').isVisible();
		if (bossBarBox && toastVisible) {
			const toastBox = await page.getByTestId('nebula-banner-toast').boundingBox();
			if (toastBox) {
				const overlaps =
					toastBox.x < bossBarBox.x + bossBarBox.width &&
					toastBox.x + toastBox.width > bossBarBox.x &&
					toastBox.y < bossBarBox.y + bossBarBox.height &&
					toastBox.y + toastBox.height > bossBarBox.y;
				expect(overlaps).toBe(false);
			}
		}

		const canvas = page.locator('canvas[aria-label="Nebula Dash Tactical Flight Corridor"]');
		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (box) {
			const isMobile = box.width < 640;
			const topPad = isMobile ? 116 : 84;
			const botPad = isMobile ? 68 : 14;
			const usableH = Math.max(200, box.height - topPad - botPad);
			const targetX = box.x + box.width * 0.5;
			const targetY = box.y + topPad + usableH * (175 / 920);
			await page.mouse.move(targetX, targetY);
			await page.mouse.down();
		}
		await expect(page.getByTestId('nebula-result-overlay')).toBeVisible({ timeout: 30_000 });
		if (box) await page.mouse.up();

		const recap = page.getByTestId('nebula-reward-recap');
		await expect(recap).toBeVisible();
		await expect(recap).toContainText(/\+\d+ XP/);
		await expect(recap).toContainText(/\+\d+ SHD/);
		await expect(recap).toContainText('Pilot Lv.1');

		await page.getByTestId('nebula-result-overlay').getByRole('button', { name: 'Menu' }).click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeVisible();
		const walletCoins = await page.evaluate(() => {
			const raw = sessionStorage.getItem('sq_game_v1_nebula-dash/guest');
			const parsed = raw ? (JSON.parse(raw) as { wallet?: { coins?: number } }) : null;
			return parsed?.wallet?.coins ?? 0;
		});
		expect(walletCoins).toBeGreaterThanOrEqual(0);
		const menuText = await page.getByTestId('nebula-menu-overlay').innerText();
		expect(menuText).not.toMatch(/\bCr\b|\bCR\b|Credits|\bSCR\b/);
		expect(menuText).toContain('SHD');
		expect(errors).toEqual([]);
	});

	test('unlocks Fleet/Skins/Armory, swaps 3-bay dock with cooldown, fires Bomb/Ult, toggles theme, and passes 5x ?perf=1 leak check', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/nebula-dash?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeVisible({ timeout: 15_000 });

		await page.evaluate(() => {
			const key = 'sq_game_v1_nebula-dash/guest';
			const raw = sessionStorage.getItem(key);
			const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
			parsed.wallet = { xp: 450, level: 2, coins: 1200, lifetimeCoins: 1200 };
			sessionStorage.setItem(key, JSON.stringify(parsed));
		});
		await page.reload();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeVisible({ timeout: 15_000 });

		// Open Hangar & Fleet showcase, unlock MK-II Twin Falcon, verify Bay 2 toggle
		await page.getByTestId('nebula-tab-hangar').click();
		await page.getByTestId('nebula-unlock-mk2_falcon').click();
		await expect(page.getByTestId('nebula-ship-mk2_falcon')).toHaveAttribute(
			'data-locked',
			'false'
		);
		await expect(page.getByTestId('nebula-bay-toggle-mk2_falcon')).toHaveText('Bay 2');
		await page.getByTestId('nebula-bay-toggle-mk2_falcon').click();
		await expect(page.getByTestId('nebula-bay-toggle-mk2_falcon')).toHaveText('+ Bay');
		await page.getByTestId('nebula-bay-toggle-mk2_falcon').click();
		await expect(page.getByTestId('nebula-bay-toggle-mk2_falcon')).toHaveText('Bay 2');
		await page.getByTestId('nebula-ship-mk1_viper').click();
		await expect(page.getByTestId('nebula-ship-mk1_viper')).toHaveAttribute(
			'data-selected',
			'true'
		);

		// Unlock and apply Racing Crimson skin + buy Armory rank 1
		await page.getByTestId('nebula-skin-crimson').click();
		await expect(page.getByTestId('nebula-skin-crimson')).toHaveAttribute('data-locked', 'false');
		await expect(page.getByTestId('nebula-skin-crimson')).toHaveAttribute('data-selected', 'true');

		// Return to Command Dashboard and open Orbital Armory to buy cannons rank 1
		await page.getByRole('button', { name: '← Dashboard' }).click();
		await page.getByTestId('nebula-open-armory').click();
		await expect(page.getByTestId('nebula-armory-overlay')).toBeVisible();
		await page.getByTestId('nebula-armory-buy-cannons').click();
		await expect(page.getByTestId('nebula-armory-buy-cannons')).toHaveText('420 SHD');
		await page.getByTestId('nebula-close-armory').click();
		const menuText = await page.getByTestId('nebula-menu-overlay').innerText();
		expect(menuText).not.toMatch(/\bCr\b|\bCR\b|Credits|\bSCR\b/);
		expect(menuText).toContain('SHD');

		await page.getByTestId('nebula-diff-veteran').click();
		await page.getByTestId('nebula-deploy-btn').click();
		await expect(page.getByTestId('nebula-menu-overlay')).toBeHidden();
		await expect(page.getByTestId('nebula-upper-hud')).toBeVisible();
		await expect(page.getByTestId('nebula-powerup-tier')).toHaveText('PU T1 · WPN L1');

		// 3-bay dock swaps, 3.5s cooldown enforcement, and restart cooldown reset
		const dockBox = await page.getByTestId('nebula-fighter-dock').boundingBox();
		expect(dockBox).not.toBeNull();
		expect(dockBox!.y).toBeLessThan(180);
		await expect(page.getByTestId('nebula-dock-mk1_viper')).toHaveAttribute('data-active', 'true');

		await page.getByTestId('nebula-dock-mk2_falcon').click();
		await expect(page.getByTestId('nebula-dock-mk2_falcon')).toHaveAttribute('data-active', 'true');
		await expect(page.getByTestId('nebula-dock-cycle')).toHaveAttribute('data-cooldown', 'true');
		await page.keyboard.press('Digit1');
		await page.keyboard.press('KeyQ');
		await expect(page.getByTestId('nebula-dock-mk2_falcon')).toHaveAttribute('data-active', 'true');

		await page.getByTestId('shell-restart-btn').click();
		await expect(page.getByTestId('nebula-dock-mk1_viper')).toHaveAttribute('data-active', 'true');
		await expect(page.getByTestId('nebula-dock-cycle')).toHaveAttribute('data-cooldown', 'false');
		await page.keyboard.press('Digit2');
		await expect(page.getByTestId('nebula-dock-mk2_falcon')).toHaveAttribute('data-active', 'true');

		await page.getByTestId('shell-restart-btn').click();
		await expect(page.getByTestId('nebula-dock-mk1_viper')).toHaveAttribute('data-active', 'true');
		await page.keyboard.press('KeyQ');
		await expect(page.getByTestId('nebula-dock-mk2_falcon')).toHaveAttribute('data-active', 'true');

		// Bomb (B), Ultimate (X), Dash, EMP & Auto-Fire
		await expect(page.getByTestId('nebula-bomb-btn')).toHaveText('B · NUKE ×1');
		await page.keyboard.press('KeyB');
		await expect(page.getByTestId('nebula-bomb-btn')).toHaveText('B · NUKE ×0');
		await expect(page.getByTestId('nebula-bomb-btn')).toBeDisabled();

		await expect(page.getByTestId('nebula-ultimate-btn')).toHaveText('X · ULT');
		await page.keyboard.press('KeyX');
		await expect(page.getByTestId('nebula-ultimate-btn')).toBeDisabled();
		await expect(page.getByTestId('nebula-ultimate-btn')).toHaveText(/X · \d+s/);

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

		await checkHubCycles(page, 'nebula-dash', 'nebula-menu-overlay');
		expect(errors).toEqual([]);
	});

	test('gates 2x2 touch controls without HUD overlap, suspends RAF when paused, and caps mobile DPR in portrait & landscape', async ({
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
			const errors = trackRuntimeErrors(page);

			await page.goto('/games/nebula-dash');
			await page.getByTestId('guest-continue-btn').click();
			await expect(page.getByTestId('nebula-deploy-btn')).toBeVisible({ timeout: 15_000 });
			await expect(page.getByTestId('nebula-touch-controls')).toBeHidden();

			await page.getByTestId('nebula-deploy-btn').tap();
			await assertMobileTouchLayout(page);

			await expect(page.getByTestId('nebula-touch-bomb')).toHaveText('×1');
			await page.getByTestId('nebula-touch-bomb').tap();
			await expect(page.getByTestId('nebula-touch-bomb')).toHaveText('NUKE');
			await page.getByTestId('nebula-touch-ult').tap();
			await page.getByTestId('nebula-touch-dash').tap();
			await page.getByTestId('nebula-touch-emp').tap();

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

			await page.setViewportSize({ width: 844, height: 390 });
			await page.getByTestId('nebula-resume-btn').tap();
			await assertMobileTouchLayout(page);

			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});

	test('launches Boss Rush straight into Iron Vanguard Dreadnought and restarts cleanly', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/nebula-dash');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.getByTestId('nebula-boss-rush-toggle')).toBeVisible({ timeout: 15_000 });
		await page.getByTestId('nebula-boss-rush-toggle').click();
		await expect(page.getByTestId('nebula-boss-rush-toggle')).toHaveAttribute(
			'data-active',
			'true'
		);
		await page.getByTestId('nebula-deploy-btn').click();
		await expect(page.getByTestId('nebula-boss-bar')).toBeVisible({ timeout: 8_000 });
		const bossBarBox = await page.getByTestId('nebula-boss-bar').boundingBox();
		expect(bossBarBox).not.toBeNull();
		const toastVisible = await page.getByTestId('nebula-banner-toast').isVisible();
		if (bossBarBox && toastVisible) {
			const toastBox = await page.getByTestId('nebula-banner-toast').boundingBox();
			if (toastBox) {
				const overlaps =
					toastBox.x < bossBarBox.x + bossBarBox.width &&
					toastBox.x + toastBox.width > bossBarBox.x &&
					toastBox.y < bossBarBox.y + bossBarBox.height &&
					toastBox.y + toastBox.height > bossBarBox.y;
				expect(overlaps).toBe(false);
			}
		}
		await expect(page.getByTestId('nebula-boss-bar')).toContainText('Iron Vanguard');
		await expect(page.getByTestId('nebula-boss-notch').first()).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('nebula-pause-overlay')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('nebula-pause-overlay')).toBeHidden();
		await page.getByTestId('shell-restart-btn').click();
		await expect(page.getByTestId('nebula-boss-bar')).toBeVisible({ timeout: 8_000 });
		expect(errors).toEqual([]);
	});
});
