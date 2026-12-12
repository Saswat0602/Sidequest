import type { ClientGameRuntimeEntry } from '#lib/platform/engine/types.js';
import {
	createEmptyUnifiedMetrics,
	createGameProgressClient,
	createOwnerScopedStorage,
	readCachedOwnerGameMetrics,
	writeCachedOwnerGameMetrics
} from '#lib/platform/progression/game-storage.js';
import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import {
	getOwnerGameStateKey,
	getResilientSessionStorage,
	readRawStorage,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

function createDescriptorMetricsLoader<TState>(
	slug: string,
	loadDescriptor: () => Promise<GameSaveDescriptor<TState>>
): (ownerId: string | null, storage?: StorageLike | null) => Promise<UnifiedGameMetrics> {
	return async (ownerId, storageOverride) => {
		const storage = storageOverride ?? getResilientSessionStorage();
		const cached = readCachedOwnerGameMetrics(slug, ownerId, storage);
		if (cached) return cached;
		if (!readRawStorage(getOwnerGameStateKey(slug, ownerId), storage)) {
			return createEmptyUnifiedMetrics();
		}
		const descriptor = await loadDescriptor();
		const scoped = createOwnerScopedStorage(storage, ownerId);
		const state = createGameProgressClient(descriptor).loadLocal(scoped);
		const metrics = descriptor.extractMetrics
			? descriptor.extractMetrics(state)
			: createEmptyUnifiedMetrics();
		writeCachedOwnerGameMetrics(slug, ownerId, metrics, storage);
		return metrics;
	};
}

/**
 * Lazy-loaded client runtime map mirroring server/games/registry.ts.
 * Adding a new game only requires adding an entry here and in game-catalog.ts.
 */
const CLIENT_RUNTIME_REGISTRY: Readonly<Record<string, ClientGameRuntimeEntry>> = {
	'kerb-racing': {
		slug: 'kerb-racing',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/kerb-racing/ui/KerbRacingApp.svelte'),
		loadMetrics: createDescriptorMetricsLoader('kerb-racing', async () => {
			const { kerbSaveDescriptor } = await import('#lib/games/kerb-racing/progression/storage.js');
			return kerbSaveDescriptor;
		})
	},
	'ping-pong': {
		slug: 'ping-pong',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/ping-pong/ui/PongGame.svelte'),
		loadMetrics: createDescriptorMetricsLoader('ping-pong', async () => {
			const { pongSaveDescriptor } = await import('#lib/games/ping-pong/progression/state.js');
			return pongSaveDescriptor;
		})
	},
	'neon-dash': {
		slug: 'neon-dash',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/neon-dash/ui/NeonDash.svelte'),
		loadMetrics: createDescriptorMetricsLoader('neon-dash', async () => {
			const { dashSaveDescriptor } = await import('#lib/games/neon-dash/progression/save.js');
			return dashSaveDescriptor;
		})
	}
};

export function getClientGameRuntime(slug: string): ClientGameRuntimeEntry | null {
	return CLIENT_RUNTIME_REGISTRY[slug] ?? null;
}

export function listClientRegisteredSlugs(): string[] {
	return Object.keys(CLIENT_RUNTIME_REGISTRY);
}
