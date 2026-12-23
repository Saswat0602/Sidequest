import { readResources, expectReleased } from '../runtime-resources.js';
import { expect, test, type Page } from '@playwright/test';

function installRendererProbe(failRasterization: boolean): void {
	function intercept(
		prototype: object,
		method: string,
		apply: (original: CallableFunction, receiver: unknown, args: unknown[]) => unknown
	): void {
		const descriptor = Object.getOwnPropertyDescriptor(prototype, method);
		const original: unknown = descriptor?.value;
		if (typeof original !== 'function') throw new Error(`Cannot intercept ${method}`);
		Object.defineProperty(prototype, method, {
			...descriptor,
			value: new Proxy(original, { apply })
		});
	}

	const contexts = new Set<WebGL2RenderingContext>();
	intercept(HTMLCanvasElement.prototype, 'getContext', (target, canvas, args) => {
		const context: unknown = Reflect.apply(target, canvas, args);
		if (context instanceof WebGL2RenderingContext) contexts.add(context);
		return context;
	});

	let acquired: WebGL2RenderingContext[] = [];
	let waiting: (() => void)[] = [];
	const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
	if (!src) throw new Error('Image source descriptor unavailable');
	const setSource: unknown = Reflect.get(src, 'set');
	if (typeof setSource !== 'function') throw new Error('Image source setter unavailable');
	Object.defineProperty(HTMLImageElement.prototype, 'src', {
		...src,
		set(this: HTMLImageElement, value: string) {
			if (value.startsWith('data:image/svg+xml;charset=utf-8,')) {
				acquired = [...contexts].filter((context) => !context.isContextLost());
				waiting.push(() => {
					Reflect.apply(setSource, this, [value]);
				});
				return;
			}
			Reflect.apply(setSource, this, [value]);
		}
	});
	if (failRasterization) {
		intercept(CanvasRenderingContext2D.prototype, 'drawImage', (target, context, args) => {
			const image = args[0];
			if (
				failRasterization &&
				image instanceof HTMLImageElement &&
				image.src.startsWith('data:image/svg+xml;charset=utf-8,')
			) {
				failRasterization = false;
				throw new Error('Injected sprite rasterization failure');
			}
			Reflect.apply(target, context, args);
		});
	}

	Object.assign(window, {
		nebulaRendererProbe: {
			waiting: () => waiting.length,
			live: () => acquired.filter((context) => !context.isContextLost()).length,
			allowNewLoads() {
				Object.defineProperty(HTMLImageElement.prototype, 'src', src);
			},
			release() {
				this.allowNewLoads();
				for (const load of waiting) load();
				waiting = [];
			}
		}
	});
}

declare global {
	interface Window {
		nebulaRendererProbe: {
			waiting(): number;
			live(): number;
			allowNewLoads(): void;
			release(): void;
		};
	}
}

async function startDelayedLaunch(page: Page, failRasterization = false): Promise<void> {
	await page.addInitScript(installRendererProbe, failRasterization);
	await page.goto('/games/nebula-dash?perf=1');
	await page.getByTestId('guest-continue-btn').click();
	await expect
		.poll(() => page.evaluate(() => window.nebulaRendererProbe.waiting()))
		.toBeGreaterThan(0);
	await expect.poll(() => page.evaluate(() => window.nebulaRendererProbe.live())).toBe(1);
	expect(await readResources(page)).toMatchObject({ renderers: 1, contexts: 1 });
}

test('releases a renderer abandoned during sprite loading without affecting its replacement', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'chromium', 'Tracks the Chromium WebGL2 context');
	await startDelayedLaunch(page);
	await page.getByTestId('shell-hub-link').click();
	await expect(page).toHaveURL('/');
	await expectReleased(page);
	await expect.poll(() => page.evaluate(() => window.nebulaRendererProbe.live())).toBe(0);
	await page.evaluate(() => window.nebulaRendererProbe.allowNewLoads());
	await page.getByTestId('play-game-nebula-dash').click();
	const deploy = page.getByTestId('nebula-deploy-btn');
	await expect(deploy).toBeVisible();
	await deploy.click();
	await expect(page.getByTestId('nebula-upper-hud')).toBeVisible();
	await page.evaluate(() => window.nebulaRendererProbe.release());
	const pause = page.getByTestId('shell-pause-btn');
	await pause.click();
	await expect(page.getByTestId('nebula-pause-overlay')).toBeVisible();
	await pause.click();
	await expect(page.getByTestId('nebula-pause-overlay')).toBeHidden();
	await expect.poll(() => page.evaluate(() => window.nebulaRendererProbe.live())).toBe(0);
});

test('releases the renderer when sprite rasterization fails after Pixi init', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'chromium', 'Tracks the Chromium WebGL2 context');
	await startDelayedLaunch(page, true);
	await page.evaluate(() => window.nebulaRendererProbe.release());
	const retry = page.getByRole('button', { name: 'Retry Launch' });
	await expect(retry).toBeVisible();
	await expect.poll(() => page.evaluate(() => window.nebulaRendererProbe.live())).toBe(0);
	await expectReleased(page);
	await retry.click();
	await expect(page.getByTestId('nebula-deploy-btn')).toBeVisible();
});

test('retires the old WebGL context on five consecutive returns to the Hub', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'chromium', 'Measures Chromium WebGL2 and heap usage');
	const cdp = await page.context().newCDPSession(page);
	const heapSamples: number[] = [];
	const canvas = page.getByLabel('Nebula Dash Tactical Flight Corridor');
	await page.goto('/games/nebula-dash?perf=1');
	await page.getByTestId('guest-continue-btn').click();
	for (let cycle = 0; cycle <= 5; cycle += 1) {
		await expect(canvas).toBeVisible();
		const context = await canvas.evaluateHandle((element) => {
			if (!(element instanceof HTMLCanvasElement)) throw new Error('Missing canvas');
			const gl = element.getContext('webgl2');
			if (!gl) throw new Error('Missing WebGL2 context');
			return gl;
		});
		try {
			expect(await context.evaluate((gl) => gl.isContextLost())).toBe(false);
			await page.getByTestId('shell-hub-link').click();
			await expect(page).toHaveURL('/');
			await expect(canvas).toHaveCount(0);
			await expect.poll(() => context.evaluate((gl) => gl.isContextLost())).toBe(true);
		} finally {
			await context.dispose();
		}
		await cdp.send('HeapProfiler.collectGarbage');
		const heap = await cdp.send('Runtime.getHeapUsage');
		heapSamples.push(heap.usedSize);
		if (cycle < 5) await page.getByTestId('play-game-nebula-dash').click();
	}
	await testInfo.attach('hub-heap-bytes-after-warm-up-and-five-cycles', {
		body: JSON.stringify(heapSamples),
		contentType: 'application/json'
	});
});
