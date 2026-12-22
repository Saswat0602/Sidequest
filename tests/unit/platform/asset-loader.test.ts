import { describe, expect, it, vi } from 'vitest';
import { fetchJsonAsset, loadAssetBatch } from '#lib/platform/assets/asset-loader.js';

describe('Platform AssetBatch Loader', () => {
	it('starts independent tasks together and reports progress as each finishes', async () => {
		const progressEvents: number[] = [];
		const rapier = Promise.withResolvers<void>();
		const pixi = vi.fn(() => Promise.resolve());
		const loading = loadAssetBatch(
			[
				{ id: 'rapier-wasm', weight: 3, load: () => rapier.promise },
				{ id: 'pixi-renderer', weight: 2, load: pixi }
			],
			{
				onProgress: (pct) => progressEvents.push(pct)
			}
		);

		expect(pixi).toHaveBeenCalledOnce();
		await Promise.resolve();
		expect(progressEvents).toEqual([0, 40]);
		rapier.resolve();
		expect(await loading).toEqual({ loadedIds: ['rapier-wasm', 'pixi-renderer'], totalWeight: 5 });
		expect(progressEvents).toEqual([0, 40, 100]);
	});

	it('aborts independent work and suppresses late progress when a sibling fails', async () => {
		const first = Promise.withResolvers<void>();
		const second = Promise.withResolvers<void>();
		const onProgress = vi.fn();
		const siblingAborted = vi.fn();
		const loading = loadAssetBatch(
			[
				{ id: 'first', load: () => first.promise },
				{
					id: 'second',
					load: (signal) => {
						signal.addEventListener('abort', siblingAborted, { once: true });
						return second.promise;
					}
				}
			],
			{ onProgress }
		);
		first.reject(new Error('First task failed.'));
		await expect(loading).rejects.toThrow('First task failed.');
		expect(siblingAborted).toHaveBeenCalledOnce();
		second.resolve();
		await Promise.resolve();
		expect(onProgress.mock.calls).toEqual([[0]]);
	});

	it('stops remaining tasks cleanly when AbortSignal cancels mid-batch', async () => {
		const controller = new AbortController();
		const secondTask = vi.fn(() => Promise.resolve());

		await expect(
			loadAssetBatch(
				[
					{
						id: 'first',
						load: () => {
							controller.abort();
							return Promise.resolve();
						}
					},
					{
						id: 'second',
						load: secondTask
					}
				],
				{ signal: controller.signal }
			)
		).rejects.toThrow(/aborted/i);

		expect(secondTask).not.toHaveBeenCalled();
	});

	it('validates fetched JSON assets against caller guards', async () => {
		const fetchSpy = vi
			.fn()
			.mockResolvedValue(new Response(JSON.stringify({ version: 2 }), { status: 200 }));
		vi.stubGlobal('fetch', fetchSpy);
		try {
			const data = await fetchJsonAsset('/assets/test.json', (raw) =>
				typeof raw === 'object' && raw !== null && 'version' in raw
					? (raw as { version: number })
					: null
			);
			expect(data.version).toBe(2);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
