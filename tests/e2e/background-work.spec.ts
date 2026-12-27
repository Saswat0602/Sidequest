import { test, expect } from '@playwright/test';

test('switching leaderboard tabs aborts outstanding global and game fetches', async ({ page }) => {
	await page.addInitScript(() => {
		const original = window.fetch.bind(window);
		window.fetch = (input, init) => {
			const url = input instanceof Request ? input.url : input.toString();
			if (url.includes('/leaderboards/global') || url.includes('/scores?')) {
				const kind = url.includes('/global') ? 'global' : 'game';
				document.documentElement.setAttribute('data-started', kind);
				return new Promise<Response>((_, reject) => {
					init?.signal?.addEventListener('abort', () => {
						document.documentElement.setAttribute('data-aborted', kind);
						reject(new DOMException('Aborted', 'AbortError'));
					});
				});
			}
			return original(input, init);
		};
	});
	await page.goto('/leaderboards');
	await expect(page.getByTestId('leaderboard-section')).toBeVisible();
	const root = page.locator('html');
	await expect(root).toHaveAttribute('data-started', 'global');
	await page.getByTestId('board-tab-kerb').click();
	await expect(root).toHaveAttribute('data-aborted', 'global');
	await expect(root).toHaveAttribute('data-started', 'game');
	await page.getByTestId('board-tab-global').click();
	await expect(root).toHaveAttribute('data-aborted', 'game');
});

test('blur suspends the game audio graph until focus returns', async ({ page }) => {
	await page.addInitScript(() => {
		window.AudioContext = class extends AudioContext {
			override suspend() {
				document.documentElement.dataset.audio = 'suspended';
				return super.suspend();
			}
			override resume() {
				document.documentElement.dataset.audio = 'resumed';
				return super.resume();
			}
		};
	});
	await page.goto('/games/ping-pong');
	await page.getByTestId('guest-continue-btn').click();
	await page.getByRole('button', { name: 'Start match' }).click();
	await expect(page.locator('canvas').first()).toBeVisible();
	await page.keyboard.press('Shift');
	await page.evaluate(() => window.dispatchEvent(new Event('blur')));
	await expect(page.locator('html')).toHaveAttribute('data-audio', 'suspended');
	await page.evaluate(() => window.dispatchEvent(new Event('focus')));
	await expect(page.locator('html')).toHaveAttribute('data-audio', 'resumed');
});
