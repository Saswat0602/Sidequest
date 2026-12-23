import { expect, type Page } from '@playwright/test';

export function readResources(page: Page) {
	return page.evaluate(() => window.sideQuestResources?.());
}

export async function expectReleased(page: Page) {
	await expect
		.poll(() => readResources(page))
		.toEqual({
			renderers: 0,
			contexts: 0,
			textureSources: 0,
			observers: 0,
			frames: 0,
			voices: 0,
			worlds: 0
		});
}

export async function checkHubCycles(page: Page, slug: string, menu: string) {
	await expect(page.getByTestId('perf-monitor')).toHaveText(/p95 [1-9]/);
	const live = await readResources(page);
	expect(live).toMatchObject({
		renderers: 1,
		contexts: 1,
		observers: 2,
		worlds: slug === 'skyhook' ? 1 : 0
	});
	if (slug !== 'skyhook') expect(live?.textureSources).toBeGreaterThan(0);
	for (let cycle = 0; cycle < 5; cycle++) {
		await page.getByTestId('shell-hub-link').click();
		await expect(page).toHaveURL('/');
		await expectReleased(page);
		if (cycle === 4) break;
		await page.getByTestId('play-game-' + slug).click();
		await expect(page.getByTestId(menu)).toBeVisible({ timeout: 15000 });
		await expect.poll(() => readResources(page)).toMatchObject({ renderers: 1, contexts: 1 });
	}
}
