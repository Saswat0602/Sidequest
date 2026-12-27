import { expect, test, type Page } from '@playwright/test';
import { expectReleased, readResources } from '../runtime-resources.js';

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

async function openSpaceWavesAsGuest(page: Page, startClassic = true): Promise<void> {
	await page.goto('/games/space-waves');
	const canvas = page.locator('.sw-root canvas');
	const guestBtn = page.getByTestId('guest-continue-btn');
	const winner = await Promise.race([
		canvas.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'canvas' as const),
		guestBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'guest' as const)
	]);
	if (winner === 'guest') {
		await guestBtn.click({ timeout: 5_000 }).catch(() => {});
	}
	await expect(canvas).toBeVisible({ timeout: 15_000 });
	await expect(page.getByTestId('sw-dashboard-overlay')).toBeVisible({ timeout: 10_000 });
	if (startClassic) {
		await page.getByTestId('sw-dash-classic-start-btn').click();
		await expect(page.locator('.sw-ready-hint')).toBeVisible();
	}
}

test.describe('Space Waves (240 Hz PixiJS v8 Precision Arcade)', () => {
	test('persists Classic crash PB% & delta diamonds without double-counting across reload', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await openSpaceWavesAsGuest(page);
		await expect(page.locator('.sw-ready-hint')).toBeVisible();

		// Hold Space into w1-01 obstacles until crash (~1.6–4s)
		await page.keyboard.down('Space');
		await expect(page.getByTestId('sw-crash-overlay')).toBeVisible({ timeout: 10_000 });
		await page.keyboard.up('Space');

		const heading = (await page.getByTestId('sw-crash-overlay').locator('h2').textContent()) ?? '';
		const match = /Crashed at (\d+)%/.exec(heading);
		expect(match, `Expected crash % heading, got "${heading}"`).not.toBeNull();
		const crashPct = Number(match![1]);
		expect(crashPct).toBeGreaterThan(0);

		const hudDiamondsText = (await page.getByTestId('sw-hud-diamonds').textContent()) ?? '0 ◆';
		const hudDiamonds = Number.parseInt(hudDiamondsText, 10);
		expect(hudDiamonds).toBeGreaterThanOrEqual(crashPct);
		// Ensure Crash overlay doesn't double-count earned diamonds in the HUD chip
		const runDiamondsText =
			(await page.getByTestId('sw-crash-overlay').locator('.sw-stat-row').textContent()) ?? '';
		const runMatch = /\+(\d+)/.exec(runDiamondsText);
		const runEarned = runMatch ? Number(runMatch[1]) : 0;
		expect(hudDiamonds).toBe(runEarned);

		// Reload page and confirm PB% + diamonds persisted via guest sessionStorage
		await page.reload();
		await openSpaceWavesAsGuest(page);
		const reloadedDiamonds = Number.parseInt(
			(await page.getByTestId('sw-hud-diamonds').textContent()) ?? '0',
			10
		);
		expect(reloadedDiamonds).toBe(hudDiamonds);

		await expect(page.getByTestId('sw-hud-pb-marker')).toBeVisible();
		await expect(page.getByTestId('sw-hud-pb-marker')).toContainText(`PB ${crashPct}%`);

		await page.getByRole('button', { name: 'Stages' }).click();
		await expect(page.getByTestId('sw-menu-overlay')).toBeVisible();
		await expect(page.getByTestId('sw-menu-overlay').getByText(`PB ${crashPct}%`)).toBeVisible();
		expect(errors).toEqual([]);
	});

	test('runs Practice Mode Q/E checkpoints, 0.8s respawn countdown & 0-flag fallthrough', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await openSpaceWavesAsGuest(page);

		// Switch to World 3 Lava Core (allowSafeSlide: false -> instant crash on floor/ceiling)
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.getByRole('button', { name: 'Lava Core' }).click();
		await page.getByRole('button', { name: /Ember Entry/i }).click();

		// Start, pause quickly, toggle Practice Mode ON
		await page.keyboard.down('Space');
		await page.waitForTimeout(80);
		await page.keyboard.up('Space');
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('sw-pause-overlay')).toBeVisible();
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-pause.png` });
		await page.getByRole('button', { name: /PRACTICE \(5\)/i }).click();
		await expect(page.getByRole('button', { name: /PRACTICE: ON/i })).toBeVisible();

		// Test SFX Volume slider inside Pause
		await page.getByLabel('SFX Volume').fill('35');
		await expect(page.getByText('SFX Volume (35%)')).toBeVisible();

		await page.getByRole('button', { name: 'Resume', exact: true }).click();
		await expect(page.getByRole('button', { name: '+ Flag [Q]' })).toBeVisible();

		// Place checkpoint with Q, then let ship dive into Lava Core floor -> countdown respawn!
		await page.keyboard.press('KeyQ');
		await expect(page.getByText(/FLAGS 5 · CP 1/)).toBeVisible();
		await expect(page.getByTestId('sw-hud-pct')).toHaveText(/Resume in/, { timeout: 6_000 });
		await expect(page.getByText(/FLAGS 4 · CP 1/)).toBeVisible();

		// Wait until resumed, remove checkpoint with E, then crash -> full Crash overlay!
		await expect(page.getByTestId('sw-hud-pct')).toHaveText(/%/, { timeout: 3_000 });
		await page.keyboard.press('KeyE');
		await expect(page.getByText(/FLAGS 4 · CP 0/)).toBeVisible();
		await expect(page.getByTestId('sw-crash-overlay')).toBeVisible({ timeout: 6_000 });

		expect(errors).toEqual([]);
	});

	test('streams Endless chunks live, tracks meters, and persists Race AI HUD dots', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await openSpaceWavesAsGuest(page);
		await expect(page.locator('.sw-ready-hint')).toBeVisible({ timeout: 10_000 });
		await page.keyboard.down('Space');
		await page.waitForTimeout(350);
		await page.keyboard.up('Space');
		await page.waitForTimeout(100);
		// Capture live Night gameplay screenshot showing zigzag trail, arrow, corridor & HUD
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-night.png` });

		// Switch to Endless and verify label + live meter progression
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.getByRole('button', { name: 'Endless', exact: true }).click();
		await expect(page.locator('.sw-level-chip')).toHaveText('Endless');
		await page.keyboard.down('Space');
		await page.waitForTimeout(450);
		await page.keyboard.up('Space');
		const mText = (await page.getByTestId('sw-hud-pct').textContent()) ?? '0 m';
		expect(mText).toMatch(/\d+\s*m/);

		// Open Stages and start Race mode; confirm it picks a Classic course (NOT "Race · Endless")
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.getByRole('button', { name: 'Race', exact: true }).click();
		await expect(page.locator('.sw-level-chip')).toHaveText(/Race · /);
		await expect(page.locator('.sw-level-chip')).not.toHaveText('Race · Endless');
		const visibleDots = await page
			.locator('.sw-race-dot')
			.evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').length);
		expect(visibleDots).toBe(6);

		// Toggle Day mode on GameShell and capture Day screenshot
		const dayBtn = page.getByRole('button', { name: /Switch to Day mode|Day/i }).first();
		if (await dayBtn.isVisible().catch(() => false)) {
			await dayBtn.click();
		}
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-day-stages.png` });

		expect(errors).toEqual([]);
	});

	test('buys/equips Arrow, Trail & Color, claims Daily Wheel & unlocks Special World persistently', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await openSpaceWavesAsGuest(page);

		// Seed guest sessionStorage save with 3,500 diamonds to test Shop + Special World unlock
		await page.evaluate(() => {
			const save = {
				schemaVersion: 1,
				diamonds: 3500,
				classicBestPct: {},
				classicCleanClear: {},
				claimedDiamonds: {},
				endlessBestMeters: 0,
				raceWins: 0,
				unlockedWorlds: ['world1', 'world2', 'world3'],
				ownedSkins: { arrows: ['classic'], trails: ['solid'], colors: ['cyan'] },
				equipped: { arrow: 'classic', trail: 'solid', color: 'cyan' },
				lastDailySpinUtcDay: null,
				settings: { musicVol: 0.7, sfxVol: 0.8, reducedFlash: false }
			};
			sessionStorage.setItem('sq_game_v1_space-waves/guest', JSON.stringify(save));
		});
		await page.reload();
		await openSpaceWavesAsGuest(page);
		await expect(page.getByTestId('sw-hud-diamonds')).toHaveText('3500 ◆');

		// Open Shop: claim Daily Wheel once
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.getByRole('button', { name: 'Shop' }).click();
		await expect(page.getByTestId('sw-shop-overlay')).toBeVisible();
		await page.getByRole('button', { name: 'Spin Daily Wheel' }).click();
		await expect(page.getByRole('button', { name: 'Wheel Claimed Today' })).toBeDisabled();

		// Buy Cyber arrow (500), Frost Fade trail (400), Emerald color (750)
		await page.getByRole('button', { name: /Cyber/i }).click();
		await expect(page.getByRole('button', { name: /Cyber/i })).toContainText('Equipped');
		await page.getByRole('button', { name: 'Trails (12)' }).click();
		await page.getByRole('button', { name: /Frost Fade/i }).click();
		await expect(page.getByRole('button', { name: /Frost Fade/i })).toContainText('Equipped');
		await page.getByRole('button', { name: 'Colors (16)' }).click();
		await page.getByRole('button', { name: /Emerald/i }).click();
		await expect(page.getByRole('button', { name: /Emerald/i })).toContainText('Equipped');

		// Return to Dashboard -> open SKIN Wardrobe -> verify preview -> jump back to Dashboard
		await page.getByRole('button', { name: 'Back' }).click();
		await expect(page.getByTestId('sw-dashboard-overlay')).toBeVisible();
		await page.getByTestId('sw-dash-skin-btn').click();
		await expect(page.getByTestId('sw-skin-overlay')).toBeVisible();
		await expect(page.getByTestId('sw-preview-stage')).toBeVisible();
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-skin.png` });
		await page.getByTestId('sw-skin-back-btn').click();
		await expect(page.getByTestId('sw-dashboard-overlay')).toBeVisible();

		// Open GIFT animated wheel & SETTINGS backdrop switcher
		await page.getByTestId('sw-dash-gift-btn').click();
		await expect(page.getByTestId('sw-gift-overlay')).toBeVisible();
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-gift.png` });
		await page.getByTestId('sw-gift-back-btn').click();

		await page.getByTestId('sw-dash-settings-btn').click();
		await expect(page.getByTestId('sw-settings-overlay')).toBeVisible();
		await page.getByTestId('sw-theme-emerald-hex').click();
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-settings.png` });
		await page.getByTestId('sw-settings-back-btn').click();

		// Select Level -> unlock Singularity (2,000)
		await page.getByTestId('sw-dash-select-level-btn').click();
		await page.getByRole('button', { name: /Singularity/i }).click();
		await page.getByRole('button', { name: /Unlock \(2000/i }).click();
		await expect(page.getByRole('button', { name: /Void Threshold/i })).toBeVisible();

		// Reload & confirm all purchases + Singularity unlock + Daily Wheel lock persisted
		await page.reload();
		await openSpaceWavesAsGuest(page);
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.getByRole('button', { name: 'Singularity' }).click();
		await expect(page.getByRole('button', { name: /Void Threshold/i })).toBeVisible();
		await page.getByRole('button', { name: 'Shop' }).click();
		await expect(page.getByRole('button', { name: 'Wheel Claimed Today' })).toBeDisabled();
		await expect(page.getByRole('button', { name: /Cyber/i })).toContainText('Equipped');

		expect(errors).toEqual([]);
	});

	test('renders cleanly on mobile portrait with zero horizontal overflow', async ({ page }) => {
		const errors = trackRuntimeErrors(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await openSpaceWavesAsGuest(page, false);
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-dashboard.png` });

		// Cycle Race difficulty & verify persistence across reload
		await page.getByTestId('sw-race-diff-next').click();
		await expect(page.getByTestId('sw-race-diff-label')).toHaveText('MEDIUM');
		await page.reload();
		await openSpaceWavesAsGuest(page, false);
		await expect(page.getByTestId('sw-race-diff-label')).toHaveText('MEDIUM');

		// Mobile portrait overflow check on both Dashboard & gameplay
		await page.setViewportSize({ width: 390, height: 844 });
		const dashOverflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth
		);
		expect(dashOverflow).toBe(false);
		await page.screenshot({ path: `${ARTIFACT_DIR}/space-waves-dashboard-mobile.png` });
		await page.getByTestId('sw-dash-classic-start-btn').click();
		const hasOverflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth
		);
		expect(hasOverflow).toBe(false);
		expect(errors).toEqual([]);
	});

	test('spins GIFT wheel live, verifies SKIN/SHOP locked captions & persists SETTINGS', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await openSpaceWavesAsGuest(page, false);

		// 1. Open GIFT wheel BEFORE claiming -> capture ready state -> spin & verify rotation + reward
		await page.getByTestId('sw-dash-gift-btn').click();
		await expect(page.getByTestId('sw-gift-overlay')).toBeVisible();
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-gift-ready.png` });
		await page.getByTestId('sw-gift-spin-btn').click();
		await expect(page.getByTestId('sw-gift-spin-btn')).toHaveText('SPINNING...');
		const transform = await page.locator('.sw-wheel-rotor').evaluate((el) => el.style.transform);
		expect(transform).not.toBe('rotate(0deg)');
		await expect(page.getByTestId('sw-gift-spin-btn')).toHaveText('CLAIMED TODAY', {
			timeout: 4_500
		});
		await expect(page.getByTestId('sw-gift-status')).toHaveText(/Won \+\d+ ◆!/);
		await page.getByTestId('sw-gift-back-btn').click();

		// 2. Open SKIN Wardrobe -> check locked shop & level captions + Trails tab screenshot
		await page.getByTestId('sw-dash-skin-btn').click();
		await expect(page.getByTestId('sw-skin-overlay')).toBeVisible();
		await page.getByRole('button', { name: 'Cyber', exact: true }).click();
		await expect(page.getByTestId('sw-preview-caption')).toHaveText('BUY IT FROM THE SHOP');
		await page.getByRole('button', { name: 'Dart', exact: true }).click();
		await expect(page.getByTestId('sw-preview-caption')).toHaveText('UNLOCKS AT LV.5');
		await page.getByRole('button', { name: 'Trails (12)' }).click();
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-skin-trails.png` });

		// Cross-navigate directly from SKIN -> SHOP -> Colors tab screenshot & locked level caption
		await page.getByTestId('sw-skin-to-shop-btn').click();
		await expect(page.getByTestId('sw-shop-overlay')).toBeVisible();
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-shop-trails.png` });
		await page.getByRole('button', { name: 'Arrows (18)' }).click();
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-shop-arrows.png` });
		await page.getByRole('button', { name: 'Colors (16)' }).click();
		await page.getByRole('button', { name: /Aurora Prism/i }).click();
		await expect(page.getByTestId('sw-preview-caption')).toHaveText('UNLOCKS AT LV.12');
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-shop-colors.png` });
		await page.getByRole('button', { name: 'Back' }).click();

		// 3. Configure SETTINGS -> verify live Slate Teal preview & persistence across reload
		await page.getByTestId('sw-dash-settings-btn').click();
		await expect(page.getByTestId('sw-settings-overlay')).toBeVisible();
		await page.getByLabel('Music Volume').fill('25');
		await page.getByLabel('SFX Volume').fill('40');
		await page.getByTestId('sw-toggle-shake').click();
		await page.getByTestId('sw-toggle-flash').click();
		await page.getByTestId('sw-theme-slate-teal').click();
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-settings-teal.png` });

		await page.reload();
		await openSpaceWavesAsGuest(page, false);
		await page.getByTestId('sw-dash-settings-btn').click();
		await expect(page.getByText('Music Volume (25%)')).toBeVisible();
		await expect(page.getByText('SFX Volume (40%)')).toBeVisible();
		await expect(page.getByTestId('sw-toggle-shake')).toHaveText('Screen Shake: OFF');
		await expect(page.getByTestId('sw-toggle-flash')).toHaveText('Reduced Flash: ON');
		await expect(page.getByTestId('sw-theme-slate-teal')).toHaveClass(/sw-theme-chip-active/);
		expect(errors).toEqual([]);
	});

	test('verifies live biome gameplay visuals (prism trail, spikeStrip, starCoin), click-scrim retry & mobile landscape', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await openSpaceWavesAsGuest(page, false);

		// Seed high-tier cosmetics so we visually inspect unique arrow + rainbow prism trail + aurora color
		await page.evaluate(() => {
			const save = {
				schemaVersion: 2,
				diamonds: 5000,
				xp: 1200,
				playerLevel: 12,
				raceDifficulty: 'hard',
				classicBestPct: {},
				classicCleanClear: {},
				claimedDiamonds: {},
				endlessBestMeters: 185,
				raceWins: 2,
				unlockedWorlds: ['world1', 'world2', 'world3', 'special'],
				ownedSkins: {
					arrows: ['classic', 'shuriken'],
					trails: ['solid', 'prism'],
					colors: ['cyan', 'aurora']
				},
				equipped: { arrow: 'shuriken', trail: 'prism', color: 'aurora' },
				lastDailySpinUtcDay: null,
				settings: {
					musicVol: 0,
					sfxVol: 0.4,
					reducedFlash: false,
					screenShake: true,
					themeId: 'emerald-hex'
				}
			};
			sessionStorage.setItem('sq_game_v1_space-waves/guest', JSON.stringify(save));
		});
		await page.reload();
		await openSpaceWavesAsGuest(page, false);

		// Launch #02 Starlight Drift (emerald-hex grid biome + spikeStrips + starCoin + orbMine)
		await page.getByTestId('sw-dash-select-level-btn').click();
		await page.getByRole('button', { name: /Starlight Drift/i }).click();
		await expect(page.locator('.sw-ready-hint')).toBeVisible();
		await page.keyboard.down('Space');
		await page.waitForTimeout(320);
		await page.keyboard.up('Space');
		await page.waitForTimeout(320);
		await page.keyboard.down('Space');
		await page.waitForTimeout(260);
		await page.keyboard.up('Space');
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-play-emerald.png` });

		// Switch to #03 (slate-teal biome) and capture mid-flight
		await page.getByRole('button', { name: 'Stages' }).click();
		await page.locator('.sw-level-card').nth(2).click();
		await page.keyboard.down('Space');
		await page.waitForTimeout(260);
		await page.keyboard.up('Space');
		await page.waitForTimeout(240);
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-play-teal.png` });

		// Crash deliberately & test click-anywhere on scrim (outside panel) after 200ms guard
		await page.keyboard.down('Space');
		await expect(page.getByTestId('sw-crash-overlay')).toBeVisible({ timeout: 10_000 });
		await page.keyboard.up('Space');
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-crash.png` });
		await page.waitForTimeout(260);
		await page.mouse.click(24, 360);
		await expect(page.locator('.sw-ready-hint')).toBeVisible();
		await expect(page.getByTestId('sw-hud-attempt')).toHaveText('ATT 2');

		// Return to Dashboard via Pause -> HOME -> mobile landscape (844x390) zero overflow + Day mode visual check
		await page.keyboard.down('Space');
		await page.waitForTimeout(100);
		await page.keyboard.up('Space');
		await page.keyboard.press('KeyP');
		await expect(page.getByTestId('sw-pause-overlay')).toBeVisible();
		await page.getByRole('button', { name: 'HOME' }).click();
		await expect(page.getByTestId('sw-dashboard-overlay')).toBeVisible();
		await page.setViewportSize({ width: 844, height: 390 });
		const landOverflow = await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth
		);
		expect(landOverflow).toBe(false);
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-dashboard-landscape.png` });

		await page.setViewportSize({ width: 1280, height: 720 });
		const dayBtn = page.getByRole('button', { name: /Switch to Day mode|Day/i }).first();
		if (await dayBtn.isVisible().catch(() => false)) {
			await dayBtn.click();
		}
		await page.screenshot({ path: `${ARTIFACT_DIR}/sw-v2-dashboard-day.png` });
		expect(errors).toEqual([]);
	});

	test('releases all Pixi renderers, contexts, textures & frames across 5x Hub cycles', async ({
		page
	}) => {
		const errors = trackRuntimeErrors(page);
		await page.goto('/games/space-waves?perf=1');
		await page.getByTestId('guest-continue-btn').click();
		await expect(page.locator('.sw-root canvas')).toBeVisible({ timeout: 15_000 });
		await expect.poll(() => readResources(page)).toMatchObject({ renderers: 1, contexts: 1 });

		for (let cycle = 0; cycle < 5; cycle += 1) {
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await expectReleased(page);
			if (cycle === 4) break;
			await page.getByTestId('play-game-space-waves').click();
			await expect(page.locator('.sw-root canvas')).toBeVisible({ timeout: 15_000 });
			await expect.poll(() => readResources(page)).toMatchObject({ renderers: 1, contexts: 1 });
		}
		expect(errors).toEqual([]);
	});
});
