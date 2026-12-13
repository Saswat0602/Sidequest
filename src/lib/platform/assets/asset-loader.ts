export interface AssetTaskItem {
	readonly id: string;
	readonly weight?: number;
	readonly load: (signal: AbortSignal) => Promise<unknown>;
}

export interface AssetLoadOptions {
	readonly onProgress?: (percent: number, completedId?: string) => void;
	readonly signal?: AbortSignal;
}

export interface AssetBatchResult {
	readonly loadedIds: readonly string[];
	readonly totalWeight: number;
}

/**
 * Loads a heterogeneous batch of game assets/runtimes (WASM modules, spritesheets,
 * JSON configs, Web Audio preloads) with normalized 0..100 progress reporting and
 * AbortSignal cancellation support.
 */
export async function loadAssetBatch(
	items: readonly AssetTaskItem[],
	options: AssetLoadOptions = {}
): Promise<AssetBatchResult> {
	const controller = new AbortController();
	const parentSignal = options.signal;
	const onParentAbort = (): void => controller.abort();
	if (parentSignal) {
		if (parentSignal.aborted) {
			controller.abort();
			throw new Error('Asset loading aborted.');
		}
		parentSignal.addEventListener('abort', onParentAbort, { once: true });
	}

	const totalWeight = items.reduce((sum, item) => sum + Math.max(1, item.weight ?? 1), 0);
	const loadedIds: string[] = [];
	let completedWeight = 0;

	try {
		if (items.length === 0) {
			options.onProgress?.(100);
			return { loadedIds, totalWeight: 0 };
		}

		options.onProgress?.(0);
		for (const item of items) {
			if (controller.signal.aborted) {
				throw new Error('Asset loading aborted.');
			}
			await item.load(controller.signal);
			if (controller.signal.aborted) {
				throw new Error('Asset loading aborted.');
			}
			completedWeight += Math.max(1, item.weight ?? 1);
			loadedIds.push(item.id);
			const pct = Math.min(100, Math.round((completedWeight / totalWeight) * 100));
			options.onProgress?.(pct, item.id);
		}
		return { loadedIds, totalWeight };
	} finally {
		parentSignal?.removeEventListener('abort', onParentAbort);
	}
}

export async function fetchJsonAsset<T>(
	url: string,
	validate: (raw: unknown) => T | null,
	signal?: AbortSignal
): Promise<T> {
	const response = await fetch(url, signal ? { signal } : undefined);
	if (!response.ok) {
		throw new Error(`Unable to fetch asset "${url}" (HTTP ${response.status}).`);
	}
	const parsed = validate(await response.json());
	if (!parsed) {
		throw new Error(`Asset "${url}" failed schema validation.`);
	}
	return parsed;
}
