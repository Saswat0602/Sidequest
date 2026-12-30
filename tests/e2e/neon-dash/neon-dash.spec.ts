import { expect, test } from '@playwright/test';
import { clearInputs, stageClearEvents } from '../../fixtures/neon-dash-replays.js';

const stageNames = [
	'Neon Pulse',
	'Gravity Shift',
	'Pulse Step',
	'Phase Shift',
	'Iron Tempo',
	'Hyper Grid'
];
for (const [index, name] of stageNames.entries()) {
	test('clears ' + name + ' through keyboard events', async ({ page }) => {
		await page.goto('/');
		await page.getByTestId('play-game-neon-dash').click();
		await page.getByTestId('guest-continue-btn').click();
		await expect(page).toHaveURL(/\/games\/neon-dash$/);
		await page.evaluate(() => {
			const queue = new Map<number, FrameRequestCallback>();
			let nextId = 0;
			let time = 10;
			const request = window.requestAnimationFrame.bind(window);
			const cancel = window.cancelAnimationFrame.bind(window);
			window.requestAnimationFrame = (callback) => {
				queue.set(++nextId, callback);
				return nextId;
			};
			window.cancelAnimationFrame = (id) => {
				queue.delete(id);
			};
			Object.assign(window, {
				restoreDashFrame: () => {
					window.requestAnimationFrame = request;
					window.cancelAnimationFrame = cancel;
				},
				dashFrame: () => {
					time += 1000 / 60;
					const callbacks = [...queue.values()];
					queue.clear();
					for (const callback of callbacks) callback(time);
				}
			});
		});
		await page
			.getByRole('button', { name: new RegExp(name) })
			.evaluate((button: HTMLButtonElement) => button.click());
		await expect(page.getByLabel('Neon Dash playfield')).toBeVisible();
		await page.evaluate(
			(ticks) => {
				const clock = window as Window & { dashFrame?: () => void; restoreDashFrame?: () => void };
				const jumps = new Set<number>(ticks);
				clock.dashFrame?.(); // First paint establishes the clock.
				for (let tick = 0; tick < 1320; tick++) {
					if (jumps.has(tick)) {
						window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
						window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
					}
					clock.dashFrame?.();
				}
			},
			[...clearInputs[index]]
		);
		await expect(page.getByRole('heading', { name: 'Stage clear' })).toBeVisible();
		if (index < stageNames.length - 1) {
			await page.getByRole('button', { name: 'Next stage' }).click();
			await expect(page.getByRole('region', { name: 'Stage', exact: true })).toContainText(
				stageNames[index + 1]
			);
			await page.getByTestId('shell-restart-btn').click();
			await expect(page.getByRole('region', { name: 'Stage', exact: true })).toContainText(
				'Attempt 2'
			);
		}
		await page.getByRole('button', { name: 'Stage select' }).click();
		await expect(
			page.getByRole('button', { name: new RegExp(name + '.*Best 100%') })
		).toBeVisible();
		await page.getByRole('link', { name: 'Game Library' }).click();
		await expect(page.getByTestId('game-card-neon-dash')).toBeVisible();
	});
}
test('supports mobile tap, pause, retry, and both themes', async ({ browser }) => {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		hasTouch: true
	});
	try {
		const page = await context.newPage();
		await page.goto('/games/neon-dash');
		await page.getByTestId('guest-continue-btn').tap();
		await page.getByRole('button', { name: 'Day mode' }).tap();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
		await page.getByRole('button', { name: 'Night mode' }).tap();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
		await page.getByRole('button', { name: /Neon Pulse/ }).tap();
		await page.getByLabel('Neon Dash playfield').tap();
		await page.getByRole('button', { name: 'Pause', exact: true }).tap();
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
		await page.getByRole('button', { name: 'Resume', exact: true }).tap();
		await page.waitForFunction(
			() =>
				Array.from(document.querySelectorAll('[role="status"]')).some(
					(el) => el.getClientRects().length > 0 && el.textContent?.includes('Retrying')
				),
			undefined,
			{ timeout: 5000 }
		);
		await expect(page.getByRole('region', { name: 'Stage', exact: true })).toContainText(
			'Attempt 2'
		);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
	} finally {
		await context.close();
	}
});

test('switches public stage boards from the stage picker and hub', async ({ page }) => {
	await page.route('**/api/games/neon-dash/scores?**', (route) =>
		route.fulfill({
			json: {
				online: true,
				entries: [
					{
						rank: 1,
						userId: 'player',
						handle: 'Runner',
						formattedValue: route.request().url().includes('gravity-shift') ? '93%' : '100%'
					}
				]
			}
		})
	);
	await page.goto('/leaderboards');
	await page.getByTestId('board-tab-neon-dash').click();
	const table = page.getByRole('table', { name: 'Stage completion rankings' });
	await expect(table).toContainText('100%');
	await page.getByRole('button', { name: 'Gravity Shift' }).click();
	await expect(table).toContainText('93%');
	await page.goto('/');
	await page.getByTestId('play-game-neon-dash').click();
	await page.getByTestId('guest-continue-btn').click();
	await page.getByText('Public stage leaderboards', { exact: true }).click();
	await expect(table).toContainText('100%');
	await page.getByRole('button', { name: 'Gravity Shift', exact: true }).click();
	await expect(table).toContainText('93%');
});

test('filters stages by difficulty and clears Velocity Hangar glide & Zenith Protocol via event stream', async ({
	page
}) => {
	await page.goto('/games/neon-dash');
	await page.getByTestId('guest-continue-btn').click();
	await page.getByTestId('dash-filter-insane').click();
	await expect(page.getByTestId('dash-stage-zenith-protocol')).toBeVisible();
	await expect(page.getByTestId('dash-stage-neon-pulse')).toHaveCount(0);

	await page.getByTestId('dash-filter-normal').click();
	await expect(page.getByTestId('dash-stage-velocity-hangar')).toBeVisible();
	await page.evaluate(() => {
		const queue = new Map<number, FrameRequestCallback>();
		let nextId = 0;
		let time = 10;
		window.requestAnimationFrame = (callback) => {
			queue.set(++nextId, callback);
			return nextId;
		};
		window.cancelAnimationFrame = (id) => {
			queue.delete(id);
		};
		Object.assign(window, {
			dashFrame: () => {
				time += 1000 / 60;
				const callbacks = [...queue.values()];
				queue.clear();
				for (const callback of callbacks) callback(time);
			}
		});
	});
	await page
		.getByTestId('dash-stage-velocity-hangar')
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect(page.getByTestId('dash-run-coins')).toBeVisible();
	await page.evaluate(
		(events) => {
			const clock = window as Window & { dashFrame?: () => void };
			let cursor = 0;
			clock.dashFrame?.();
			for (let tick = 0; tick < 1320; tick++) {
				while (cursor < events.length && Math.floor(events[cursor] / 2) <= tick) {
					const down = (events[cursor] & 1) === 1;
					window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space' }));
					cursor += 1;
				}
				clock.dashFrame?.();
			}
		},
		[...stageClearEvents[6]]
	);
	await expect(page.getByRole('heading', { name: 'Stage clear' })).toBeVisible();
});
