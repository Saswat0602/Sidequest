import { expect, test } from '@playwright/test';

test.describe('Phase 3 timing HUD, minimap, and pause modal', () => {
	test('renders lap timer, minimap, mute toggle, and freeze/restart pause flow', async ({
		page
	}) => {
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

		await page.getByTestId('drive-now-btn').click();

		await expect(page.getByTestId('lap-counter')).toHaveText('LAP 1/3');
		await expect(page.getByTestId('best-lap')).toHaveText('--:--.---');
		await expect(page.getByTestId('sector-splits')).toBeVisible();
		await expect(page.getByTestId('input-bars')).toBeVisible();
		await expect(page.getByTestId('tyre-heat')).toBeVisible();
		await expect(page.getByTestId('shift-light')).toBeVisible();
		await expect(page.getByLabel('Club Circuit minimap')).toBeVisible();
		await expect(page.getByTestId('minimap-player-dot')).toBeVisible();

		// Wait for F1 starting lights out, then drive briefly to verify timer and speed advance
		await expect(page.getByTestId('countdown-overlay')).toBeHidden({ timeout: 18000 });
		await page.keyboard.down('KeyW');
		await expect
			.poll(async () => Number((await page.getByTestId('speed-value').textContent()) ?? '0'), {
				timeout: 5000
			})
			.toBeGreaterThanOrEqual(25);
		await page.keyboard.up('KeyW');

		const timerTextBeforePause = await page.getByTestId('lap-timer').textContent();
		expect(timerTextBeforePause).not.toBe('00:00.000');

		// Toggle mute via HUD button before pausing
		const muteBtn = page.getByTestId('mute-button');
		await expect(muteBtn).toHaveAttribute('aria-pressed', 'false');
		await muteBtn.click();
		await expect(muteBtn).toHaveAttribute('aria-pressed', 'true');
		await muteBtn.click();
		await expect(muteBtn).toHaveAttribute('aria-pressed', 'false');

		// Escape stays free for fullscreen/modals; P pauses and freezes the timer
		await page.keyboard.press('Escape');
		const pauseModal = page.getByTestId('pause-modal');
		await expect(pauseModal).toBeHidden();
		await page.keyboard.press('KeyP');
		await expect(pauseModal).toBeVisible();

		const frozenTimer = await page.getByTestId('lap-timer').textContent();
		expect(frozenTimer).not.toBe('00:00.000');
		const pausedRafCount = await page.evaluate(async () => {
			const origRaf = window.requestAnimationFrame.bind(window);
			let count = 0;
			window.requestAnimationFrame = (cb) => {
				count += 1;
				return origRaf(cb);
			};
			await new Promise((resolve) => setTimeout(resolve, 160));
			window.requestAnimationFrame = origRaf;
			return count;
		});
		expect(pausedRafCount).toBe(0);
		await expect(page.getByTestId('lap-timer')).toHaveText(frozenTimer ?? '');

		// Toggle mute from inside PauseModal
		await pauseModal.getByRole('button', { name: 'Mute Audio' }).click();
		await expect(muteBtn).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('shell-mute-btn')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('shell-mute-btn')).toContainText('Muted');

		// Resume hides PauseModal, then pause again via P and Restart resets cleanly
		await page.getByTestId('resume-button').click();
		await expect(pauseModal).toBeHidden();
		await page.keyboard.press('KeyP');
		await expect(pauseModal).toBeVisible();

		await page.getByTestId('restart-button').click();
		await expect(pauseModal).toBeHidden();
		await expect(page.getByTestId('speed-value')).toHaveText('0');
		await expect(page.getByTestId('lap-timer')).toHaveText('00:00.000');

		// Confirm zero overflow at mobile viewport too
		await page.setViewportSize({ width: 390, height: 844 });
		const mobileOverflow = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight
		}));
		expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
		expect(mobileOverflow.scrollHeight).toBeLessThanOrEqual(mobileOverflow.innerHeight);

		expect(consoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});
});
