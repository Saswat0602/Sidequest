import { expect, test } from '@playwright/test';

test.describe('Phase 1 WebGL viewport', () => {
	test('mounts 3D canvas cleanly with zero console errors or overflow', async ({ page }) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];

		page.on('console', (msg) => {
			if (msg.type() === 'error') {
				consoleErrors.push(msg.text());
			}
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/games/kerb-racing');
		await page.getByTestId('guest-continue-btn').click();

		await expect(page).toHaveTitle(/Kerb Racing/);
		const iconHref = await page.locator('link[rel="icon"]').getAttribute('href');
		expect(iconHref).toBeTruthy();

		const canvas = page.getByLabel('Kerb Racing 3D Viewport');
		await expect(canvas).toBeVisible();

		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		expect(box?.width ?? 0).toBeGreaterThanOrEqual(300);
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(300);

		const overflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
		expect(overflow.scrollHeight).toBeLessThanOrEqual(overflow.innerHeight);

		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
		expect(mobileOverflow.scrollHeight).toBeLessThanOrEqual(mobileOverflow.innerHeight);

		// Navigating away exercises GameCanvas $effect teardown and WebGL disposal
		await page.goto('about:blank');

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('pauses cleanly on webglcontextlost and restores scene on webglcontextrestored without console errors', async ({
		page
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => {
			pageErrors.push(error.message);
		});

		await page.goto('/games/kerb-racing');
		await page.getByTestId('guest-continue-btn').click();
		await page.getByTestId('drive-now-btn').click();
		await expect(page.getByLabel('Club Circuit minimap')).toBeVisible();

		await page.evaluate(() => {
			const canvas = document.querySelector<HTMLCanvasElement>(
				'canvas[aria-label="Kerb Racing 3D Viewport"]'
			);
			if (!canvas) throw new Error('Kerb Racing canvas missing');
			const event = new Event('webglcontextlost', { cancelable: true });
			const notCanceled = canvas.dispatchEvent(event);
			if (notCanceled) {
				throw new Error('webglcontextlost listener did not call preventDefault()');
			}
		});

		await expect(page.getByTestId('webgl-context-lost-banner')).toBeVisible();
		await expect(page.getByTestId('pause-modal')).toBeVisible();

		await page.evaluate(() => {
			const canvas = document.querySelector<HTMLCanvasElement>(
				'canvas[aria-label="Kerb Racing 3D Viewport"]'
			);
			if (!canvas) throw new Error('Kerb Racing canvas missing');
			canvas.dispatchEvent(new Event('webglcontextrestored'));
		});

		await expect(page.getByTestId('webgl-context-lost-banner')).toBeHidden();
		await page.getByTestId('resume-button').click();
		await expect(page.getByTestId('pause-modal')).toBeHidden();

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('caps mobile canvas DPR <= 1.5 at DPR 3 (portrait & landscape) and cancels wheel/contextmenu on all play surfaces', async ({
		browser
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			hasTouch: true,
			isMobile: true
		});
		try {
			const page = await context.newPage();
			const checkCanvasGuards = async (selector: string) => {
				return page.evaluate((sel) => {
					const canvas = document.querySelector<HTMLCanvasElement>(sel);
					if (!canvas) throw new Error(`Canvas missing: ${sel}`);
					const rect = canvas.getBoundingClientRect();
					const effectiveDpr = rect.width > 0 ? canvas.width / rect.width : 0;
					const wheelNotCanceled = canvas.dispatchEvent(
						new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 })
					);
					const ctxMenuNotCanceled = canvas.dispatchEvent(
						new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
					);
					const style = window.getComputedStyle(canvas);
					return {
						effectiveDpr,
						wheelCanceled: !wheelNotCanceled,
						contextMenuCanceled: !ctxMenuNotCanceled,
						touchAction: style.touchAction,
						userSelect: style.userSelect
					};
				}, selector);
			};

			// 1. Kerb Racing (portrait + landscape)
			await page.goto('/games/kerb-racing');
			await page.getByTestId('guest-continue-btn').tap();
			await page.getByTestId('drive-now-btn').tap();
			await expect(page.getByLabel('Club Circuit minimap')).toBeVisible();
			// Because we tapped with pointerType === 'touch', touch controls are revealed automatically
			await expect(page.getByTestId('touch-controls')).toBeVisible();

			const kerbPortrait = await checkCanvasGuards('canvas[aria-label="Kerb Racing 3D Viewport"]');
			expect(kerbPortrait.effectiveDpr).toBeGreaterThanOrEqual(1);
			expect(kerbPortrait.effectiveDpr).toBeLessThanOrEqual(1.55);
			expect(kerbPortrait.wheelCanceled).toBe(true);
			expect(kerbPortrait.contextMenuCanceled).toBe(true);
			expect(kerbPortrait.touchAction).toBe('none');

			await page.setViewportSize({ width: 844, height: 390 });
			await page.waitForTimeout(100);
			const kerbLandscape = await checkCanvasGuards('canvas[aria-label="Kerb Racing 3D Viewport"]');
			expect(kerbLandscape.effectiveDpr).toBeLessThanOrEqual(1.55);

			// 2. Ping Pong (landscape 844x390 & portrait 390x844)
			await page.setViewportSize({ width: 390, height: 844 });
			await page.goto('/games/ping-pong');
			await page.getByRole('button', { name: 'Start match' }).tap();
			const pongPortrait = await checkCanvasGuards('canvas[aria-label="Ping Pong court"]');
			expect(pongPortrait.effectiveDpr).toBeLessThanOrEqual(1.55);
			expect(pongPortrait.wheelCanceled).toBe(true);
			expect(pongPortrait.contextMenuCanceled).toBe(true);

			await page.setViewportSize({ width: 844, height: 390 });
			await page.waitForTimeout(100);
			const pongLandscape = await checkCanvasGuards('canvas[aria-label="Ping Pong court"]');
			expect(pongLandscape.effectiveDpr).toBeLessThanOrEqual(1.55);

			// 3. Neon Dash (portrait & landscape)
			await page.setViewportSize({ width: 390, height: 844 });
			await page.goto('/games/neon-dash');
			await page.getByRole('button', { name: /Neon Pulse/ }).tap();
			await expect(page.getByLabel('Neon Dash playfield')).toBeVisible();
			const dashPortrait = await checkCanvasGuards('canvas[aria-label="Neon Dash playfield"]');
			expect(dashPortrait.effectiveDpr).toBeLessThanOrEqual(1.55);
			expect(dashPortrait.wheelCanceled).toBe(true);
			expect(dashPortrait.contextMenuCanceled).toBe(true);

			await page.setViewportSize({ width: 844, height: 390 });
			await page.waitForTimeout(100);
			const dashLandscape = await checkCanvasGuards('canvas[aria-label="Neon Dash playfield"]');
			expect(dashLandscape.effectiveDpr).toBeLessThanOrEqual(1.55);
		} finally {
			await context.close();
		}
	});

	test('reveals Kerb touch controls on fine-pointer desktop only after a real touch pointerdown', async ({
		browser
	}) => {
		const context = await browser.newContext({
			viewport: { width: 1280, height: 720 },
			hasTouch: false
		});
		try {
			const page = await context.newPage();
			await page.goto('/games/kerb-racing');
			await page.getByTestId('guest-continue-btn').click();
			await page.getByTestId('drive-now-btn').click();
			await expect(page.getByLabel('Club Circuit minimap')).toBeVisible();
			await expect(page.getByTestId('touch-controls')).toHaveCount(0);

			await page.evaluate(() => {
				window.dispatchEvent(
					new PointerEvent('pointerdown', {
						bubbles: true,
						pointerType: 'touch',
						pointerId: 9
					})
				);
			});
			await expect(page.getByTestId('touch-controls')).toBeVisible();
		} finally {
			await context.close();
		}
	});
});
