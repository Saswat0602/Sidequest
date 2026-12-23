import { test, expect } from '@playwright/test';

for (const slug of ['skyhook', 'shooter']) {
	test(`${slug} updates the backing store when only display density changes and in fullscreen`, async ({
		page
	}, info) => {
		test.skip(info.project.name !== 'chromium', 'Desktop Chromium display emulation');
		// CDP changes devicePixelRatio without delivering the OS media query event.
		await page.addInitScript(() => {
			const match = window.matchMedia.bind(window);
			window.matchMedia = (query) => {
				const media = match(query);
				if (query.startsWith('(resolution:')) {
					window.addEventListener(
						'display-moved',
						() => {
							if (!media.matches) media.dispatchEvent(new Event('change'));
						},
						{ once: true }
					);
				}
				return media;
			};
		});
		await page.goto('/games/' + slug);
		await page.getByTestId('guest-continue-btn').click();
		const canvas = page.locator('canvas').first();
		await expect(canvas).toBeVisible({ timeout: 15000 });
		await expect(page.getByTestId(slug + '-menu')).toBeVisible();
		const session = await page.context().newCDPSession(page);
		const ratio = () =>
			canvas.evaluate((el) => (el as HTMLCanvasElement).width / el.getBoundingClientRect().width);
		for (const dpr of [2, 1.25]) {
			await session.send('Emulation.setDeviceMetricsOverride', {
				...page.viewportSize()!,
				deviceScaleFactor: dpr,
				mobile: false
			});
			await page.evaluate(() => window.dispatchEvent(new Event('display-moved')));
			await expect.poll(ratio).toBeCloseTo(dpr, 2);
		}
		await page.keyboard.press('f');
		await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
		await expect.poll(ratio).toBeCloseTo(1.25, 2);
	});
}
