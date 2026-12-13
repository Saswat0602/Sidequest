import { describe, expect, it, vi } from 'vitest';
import { fetchJsonAsset, loadAssetBatch } from '#lib/platform/assets/asset-loader.js';

describe('Platform AssetBatch Loader', () => {
	it('reports deterministic 0..100 progress across weighted asset tasks', async () => {
		const progressEvents: number[] = [];
		const result = await loadAssetBatch(
			[
				{ id: 'rapier-wasm', weight: 3, load: () => Promise.resolve() },
				{ id: 'pixi-renderer', weight: 2, load: () => Promise.resolve() },
				{ id: 'audio-pack', weight: 1, load: () => Promise.resolve() }
			],
			{
				onProgress: (pct) => progressEvents.push(pct)
			}
		);

		expect(result.loadedIds).toEqual(['rapier-wasm', 'pixi-renderer', 'audio-pack']);
		expect(result.totalWeight).toBe(6);
		expect(progressEvents).toEqual([0, 50, 83, 100]);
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
