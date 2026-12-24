import { expect, test } from '@playwright/test';

test('launches from the hub and completes a local match with a rematch', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/');
	await page.getByTestId('play-game-ping-pong').click();
	await page.getByTestId('guest-continue-btn').click();
	await expect(page).toHaveURL(/\/games\/ping-pong$/);
	const records = page.getByRole('region', { name: 'Personal records' });
	await expect(records).toContainText('Solo wins');
	await expect(records).toContainText('Best rally');
	await expect(page.getByRole('region', { name: 'Overdrive power-ups' })).toBeVisible();
	await page.getByRole('button', { name: 'Local versus' }).click();
	await page.getByRole('button', { name: 'Classic', exact: true }).click();
	await expect(page.getByRole('region', { name: 'Overdrive power-ups' })).toHaveCount(0);
	await page.getByRole('button', { name: '5', exact: true }).click();
	// Make each serve miss the left paddle and move the right paddle out of the ball's path.
	await page.evaluate(() => {
		Math.random = () => 0;
	});
	await page.getByRole('button', { name: 'Start match' }).click();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
	await page.keyboard.press('KeyP');
	await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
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
	await page.getByRole('button', { name: 'Resume', exact: true }).click();
	await page.keyboard.down('KeyW');
	await page.keyboard.down('ArrowUp');
	await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible({ timeout: 20_000 });
	await page.keyboard.up('KeyW');
	await page.keyboard.up('ArrowUp');
	await page.getByRole('button', { name: 'Rematch' }).click();
	await expect(page.getByLabel('Scoreboard')).toContainText('First to 5');
	await page.getByRole('link', { name: 'Game Library' }).click();
	await expect(page.getByTestId('game-card-ping-pong')).toBeVisible();
	expect(errors).toEqual([]);
});

test('plays a solo match and accepts mobile tap controls', async ({ browser }) => {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		hasTouch: true
	});
	try {
		const page = await context.newPage();
		await page.goto('/games/ping-pong');
		await page.getByTestId('guest-continue-btn').tap();
		await expect(page.getByRole('button', { name: 'Pro', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await page.getByRole('button', { name: 'Start match' }).tap();
		await page.getByLabel('Ping Pong court').tap({ position: { x: 35, y: 65 } });
		await expect(page.getByRole('button', { name: 'Player 1 smash' })).toHaveAttribute(
			'aria-disabled',
			'true'
		);
		await page.getByRole('button', { name: 'Pause', exact: true }).tap();
		await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
	} finally {
		await context.close();
	}
});

test('shows a collected Overdrive pickup on the live court', async ({ page }) => {
	await page.goto('/games/ping-pong');
	await page.getByTestId('guest-continue-btn').click();
	await page.getByRole('button', { name: 'Local versus' }).click();
	await page.evaluate(() => {
		Math.random = () => 0.5;
	});
	await page.getByRole('button', { name: 'Start match' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Goal shield' })).toBeVisible({
		timeout: 12_000
	});
});

test('switches table themes, shows post-match stats, and enforces Arcade Cup isolation', async ({
	page
}) => {
	const errors: string[] = [];
	const scorePosts: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('request', (req) => {
		if (req.url().includes('/scores') || req.url().includes('/runs')) {
			scorePosts.push(`${req.method()} ${req.url()}`);
		}
	});
	await page.goto('/games/ping-pong');
	await page.getByTestId('guest-continue-btn').click();
	for (const theme of ['Wood', 'Clay', 'Glass', 'Slate'] as const) {
		await page.getByRole('button', { name: theme, exact: true }).click();
		await expect(page.locator('.pong-cabinet')).toHaveAttribute(
			'data-table-theme',
			theme.toLowerCase()
		);
	}
	await page.getByRole('button', { name: 'Arcade Cup' }).click();
	await page.getByRole('button', { name: 'Classic', exact: true }).click();
	await page.getByRole('button', { name: '5', exact: true }).click();
	await expect(page.getByText('1. Rookie')).toBeVisible();
	await expect(page.getByText('2. Pro')).toBeVisible();
	await expect(page.getByText('3. Overlord')).toBeVisible();

	// Make serves head left so holding W guarantees a fast loss at Tier 1 (Rookie)
	await page.evaluate(() => {
		Math.random = () => 0;
	});
	await page.getByRole('button', { name: 'Start match' }).click();
	await expect(page.getByLabel('Scoreboard')).toContainText('Cup · Rookie');
	await page.keyboard.down('KeyW');
	await expect(page.getByTestId('pong-cup-retry')).toBeVisible({ timeout: 25_000 });
	await page.keyboard.up('KeyW');
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('Total Hits');
	await expect(dialog).toContainText('Smash Hits');
	await expect(dialog).toContainText('Smash Aces');
	await expect(dialog).toContainText('Shield Saves');
	await expect(dialog).toContainText('Longest Rally');
	await page.getByTestId('pong-cup-retry').click();
	await expect(page.getByLabel('Scoreboard')).toContainText('Cup · Rookie');
	await page.keyboard.press('KeyP');
	await page.getByRole('button', { name: 'Match setup' }).click();
	await expect(page.getByRole('region', { name: 'Personal records' })).toContainText('0 Solo wins');
	await expect(page.getByRole('region', { name: 'Personal records' })).toContainText('0 Cup wins');
	expect(scorePosts).toEqual([]);
	expect(errors).toEqual([]);
});
