import { expect, test, type Page } from '@playwright/test';

async function countFrameRequests(page: Page): Promise<number> {
	return page.evaluate(async () => {
		const requestFrame = requestAnimationFrame;
		let count = 0;
		window.requestAnimationFrame = (callback) => {
			count += 1;
			return requestFrame.call(window, callback);
		};
		try {
			await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
			return count;
		} finally {
			window.requestAnimationFrame = requestFrame;
		}
	});
}

for (const [slug, start, pause] of [
	['shooter', 'shooter-start-btn', 'shooter-pause-modal'],
	['skyhook', 'skyhook-start-btn', 'skyhook-pause-modal'],
	['nebula-dash', 'nebula-deploy-btn', 'nebula-pause-overlay']
] as const) {
	test(`${slug} stops requesting frames in the menu, on pause, and after returning to the Hub`, async ({
		page
	}) => {
		await page.goto(`/games/${slug}`);
		await page.getByTestId('guest-continue-btn').click();
		const startButton = page.getByTestId(start);
		await expect(startButton).toBeVisible();
		await expect.poll(() => countFrameRequests(page)).toBe(0);

		await startButton.click();
		await expect.poll(() => countFrameRequests(page)).toBeGreaterThan(0);
		await page.getByTestId('shell-pause-btn').click();
		await expect(page.getByTestId(pause)).toBeVisible();
		await expect.poll(() => countFrameRequests(page)).toBe(0);

		await page.getByTestId('shell-hub-link').click();
		await expect(page.getByTestId('game-hub')).toBeVisible();
		await expect.poll(() => countFrameRequests(page)).toBe(0);
	});
}
