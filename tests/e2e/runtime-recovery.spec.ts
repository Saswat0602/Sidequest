import { expect, test } from '@playwright/test';

test('the guest launch button waits for hydration before accepting input', async ({ page }) => {
	const startModule = Promise.withResolvers<void>();
	const releaseModule = Promise.withResolvers<void>();
	await page.route('**/_app/immutable/entry/start.*.js', async (route) => {
		startModule.resolve();
		await releaseModule.promise;
		await route.continue();
	});
	await page.goto('/games/ping-pong', { waitUntil: 'commit' });
	const guest = page.getByTestId('guest-continue-btn');
	try {
		await startModule.promise;
		await expect(guest).toBeDisabled();
	} finally {
		releaseModule.resolve();
	}
	await expect(guest).toBeEnabled();
	await guest.click();
	await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();
});

test('a Svelte game releases its failed court and can start a fresh match', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/games/ping-pong');
	await page.getByTestId('guest-continue-btn').click();
	await page.getByRole('button', { name: 'Start match' }).click();
	const court = page.getByLabel('Ping Pong court');
	await expect(court).toBeVisible();
	await court.evaluate((element) => {
		if (!(element instanceof HTMLCanvasElement)) throw new Error('Missing court canvas');
		const context = element.getContext('2d');
		if (!context) throw new Error('Missing court context');
		context.fillRect = () => {
			throw new Error('Injected frame failure');
		};
	});
	const fallback = page.getByTestId('game-crash-fallback');
	await expect(fallback).toHaveText(/Ping Pong stopped unexpectedly/);
	await expect(court).toHaveCount(0);
	await page.getByTestId('game-crash-retry').click();
	await page.getByRole('button', { name: 'Start match' }).click();
	await expect(court).toBeVisible();
	await page.keyboard.press('KeyP');
	await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
	expect(errors).toEqual([]);
});

test('an imperative game stops after a resize failure and restores controls on retry', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/games/nebula-dash');
	await page.getByTestId('guest-continue-btn').click();
	await page.getByTestId('nebula-deploy-btn').click();
	await expect(page.getByTestId('nebula-upper-hud')).toBeVisible();
	const canvas = page.getByLabel('Nebula Dash Tactical Flight Corridor');
	await canvas.evaluate((element) => {
		if (!(element instanceof HTMLCanvasElement)) throw new Error('Missing flight corridor');
		let width = element.width;
		Object.defineProperty(element, 'width', {
			configurable: true,
			get: () => width,
			set: (next: number) => {
				width = next;
				Reflect.deleteProperty(element, 'width');
				throw new Error('Injected resize failure');
			}
		});
	});
	const viewport = page.viewportSize();
	if (!viewport) throw new Error('Missing test viewport');
	await page.setViewportSize({ width: viewport.width + 43, height: viewport.height + 57 });
	await expect(page.getByTestId('game-crash-fallback')).toHaveText(
		/Nebula Dash stopped unexpectedly/
	);
	await expect(canvas).toHaveCount(0);
	await page.getByTestId('game-crash-retry').click();
	await page.getByTestId('nebula-deploy-btn').click();
	await expect(canvas).toBeVisible();
	await page.keyboard.press('KeyP');
	await expect(page.getByTestId('nebula-pause-overlay')).toBeVisible();
	await page.getByTestId('shell-hub-link').click();
	await expect(page).toHaveURL('/');
	expect(errors).toEqual([]);
});

test('Nebula Dash retires its failed WebGL renderer after a running frame throws', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'chromium', 'Reads the retired Chromium WebGL2 context');
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/games/nebula-dash');
	await page.getByTestId('guest-continue-btn').click();
	await page.getByTestId('nebula-deploy-btn').click();
	await expect(page.getByTestId('nebula-upper-hud')).toBeVisible();
	const canvas = page.getByLabel('Nebula Dash Tactical Flight Corridor');
	const context = await canvas.evaluateHandle((element) => {
		if (!(element instanceof HTMLCanvasElement)) throw new Error('Missing flight corridor');
		const gl = element.getContext('webgl2');
		if (!gl) throw new Error('Missing WebGL2 context');
		gl.clear = () => {
			Reflect.deleteProperty(gl, 'clear');
			throw new Error('Injected WebGL frame failure');
		};
		return gl;
	});
	try {
		await expect(page.getByTestId('game-crash-fallback')).toBeVisible();
		await expect(canvas).toHaveCount(0);
		await expect.poll(() => context.evaluate((gl) => gl.isContextLost())).toBe(true);
		await page.getByTestId('game-crash-hub').click();
		await expect(page).toHaveURL('/');
		expect(errors).toEqual([]);
	} finally {
		await context.dispose();
	}
});
