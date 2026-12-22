import { expect, test, type Locator, type Page } from '@playwright/test';

const games = [
	{
		slug: 'kerb-racing',
		canvas: 'Kerb Racing 3D Viewport',
		setup: ['open-select-btn', 'mode-time-trial'],
		start: 'launch-track-btn',
		pause: 'pause-modal',
		timer: 'lap-timer'
	},
	{
		slug: 'shooter',
		canvas: 'Shooter Tactical Arena',
		setup: [],
		start: 'shooter-start-btn',
		pause: 'shooter-pause-modal'
	},
	{
		slug: 'skyhook',
		canvas: 'Skyhook Physics Arena',
		setup: [],
		start: 'skyhook-start-btn',
		pause: 'skyhook-pause-modal',
		timer: 'skyhook-timer'
	},
	{
		slug: 'nebula-dash',
		canvas: 'Nebula Dash Tactical Flight Corridor',
		setup: [],
		start: 'nebula-deploy-btn',
		pause: 'nebula-pause-overlay'
	}
] as const;

function observeRealWebGL(canvas: Locator) {
	return canvas.evaluateHandle((element) => {
		if (!(element instanceof HTMLCanvasElement)) throw new Error('Missing WebGL canvas');
		const context = element.getContext('webgl2');
		if (!context) throw new Error('Missing WebGL2 context');
		const loss = context.getExtension('WEBGL_lose_context');
		if (!loss) throw new Error('Missing WEBGL_lose_context');
		let draws = 0;
		for (const name of ['drawArrays', 'drawElements', 'drawElementsInstanced'] as const) {
			const draw: unknown = Reflect.get(context, name);
			if (typeof draw !== 'function') throw new Error(`Missing WebGL draw method ${name}`);
			Object.defineProperty(context, name, {
				value(...args: unknown[]) {
					draws += 1;
					Reflect.apply(draw, context, args);
				}
			});
		}
		return {
			lose: () => loss.loseContext(),
			restore: () => loss.restoreContext(),
			isLost: () => context.isContextLost(),
			draws: () => draws
		};
	});
}

async function letBrowserPaint(page: Page): Promise<void> {
	await page.evaluate(async () => {
		for (let frame = 0; frame < 6; frame += 1) await new Promise(requestAnimationFrame);
	});
}

async function returnToHub(
	page: Page,
	canvas: Locator,
	context: Awaited<ReturnType<typeof observeRealWebGL>>
): Promise<void> {
	await page.getByTestId('shell-hub-link').click();
	await expect(page).toHaveURL('/');
	await expect(page.getByTestId('game-hub')).toBeVisible();
	await expect(canvas).toHaveCount(0);
	await expect.poll(() => context.evaluate((probe) => probe.isLost())).toBe(true);
}

for (const game of games) {
	test(`${game.slug} pauses for real WebGL loss, repaints on restore, and retires at the Hub`, async ({
		page
	}, testInfo) => {
		test.skip(testInfo.project.name !== 'chromium', 'Uses the Chromium software WebGL2 context');
		test.setTimeout(45_000);
		const cdp = await page.context().newCDPSession(page);
		async function sampleHeap(): Promise<number> {
			await cdp.send('HeapProfiler.collectGarbage');
			return (await cdp.send('Runtime.getHeapUsage')).usedSize;
		}
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`/games/${game.slug}?perf=1`);
		await page.getByTestId('guest-continue-btn').click();
		for (const button of game.setup) await page.getByTestId(button).click();
		await page.getByTestId(game.start).click();
		const canvas = page.getByLabel(game.canvas);
		const pause = page.getByTestId(game.pause);
		const shellPause = page.getByTestId('shell-pause-btn');
		const timer = 'timer' in game ? page.getByTestId(game.timer) : null;
		const context = await observeRealWebGL(canvas);
		try {
			await expect.poll(() => context.evaluate((probe) => probe.draws())).toBeGreaterThan(0);
			await context.evaluate((probe) => probe.lose());
			await expect(pause).toBeVisible();
			await expect(shellPause).toBeHidden();
			await page.keyboard.press('KeyP');
			await expect(pause).toBeVisible();
			const frozenTime = await timer?.textContent();
			const lostDraws = await context.evaluate((probe) => probe.draws());
			await letBrowserPaint(page);
			expect(await context.evaluate((probe) => probe.draws())).toBe(lostDraws);
			expect(await timer?.textContent()).toBe(frozenTime);

			await context.evaluate((probe) => probe.restore());
			await expect.poll(() => context.evaluate((probe) => probe.isLost())).toBe(false);
			await expect
				.poll(() => context.evaluate((probe) => probe.draws()))
				.toBeGreaterThan(lostDraws);
			await expect(shellPause).toHaveAccessibleName('Resume game (P)');
			await expect(pause).toBeVisible();
			const restoredDraws = await context.evaluate((probe) => probe.draws());
			await letBrowserPaint(page);
			expect(await context.evaluate((probe) => probe.draws())).toBe(restoredDraws);
			expect(await timer?.textContent()).toBe(frozenTime);
			await shellPause.click();
			await expect(pause).toBeHidden();
			await expect
				.poll(() => context.evaluate((probe) => probe.draws()))
				.toBeGreaterThan(restoredDraws);
			if (timer && frozenTime) await expect(timer).not.toHaveText(frozenTime);

			await shellPause.click();
			await expect(pause).toBeVisible();
			await context.evaluate((probe) => probe.lose());
			await expect(shellPause).toBeHidden();
			await context.evaluate((probe) => probe.restore());
			await expect(shellPause).toHaveAccessibleName('Resume game (P)');
			await expect(pause).toBeVisible();
			await returnToHub(page, canvas, context);
		} finally {
			await context.dispose();
		}

		const heapSamples = [await sampleHeap()];
		for (let cycle = 0; cycle < 5; cycle += 1) {
			await page.getByTestId(`play-game-${game.slug}`).click();
			await expect(page.getByTestId(game.setup.at(0) ?? game.start)).toBeVisible();
			await expect(canvas).toBeVisible();
			const replacement = await observeRealWebGL(canvas);
			try {
				expect(await replacement.evaluate((probe) => probe.isLost())).toBe(false);
				await returnToHub(page, canvas, replacement);
			} finally {
				await replacement.dispose();
			}
			heapSamples.push(await sampleHeap());
		}
		await testInfo.attach('hub-heap-bytes-after-warm-up-and-five-cycles', {
			body: JSON.stringify(heapSamples),
			contentType: 'application/json'
		});
		expect(errors).toEqual([]);
	});
}
