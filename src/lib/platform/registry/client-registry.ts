import type { Component } from 'svelte';
import type {
	ClientGameRuntimeEntry,
	ClientGuestSyncOptions,
	PlayableGame
} from '#lib/platform/engine/types.js';
import {
	createEmptyUnifiedMetrics,
	createGameProgressClient,
	createOwnerScopedStorage,
	readCachedOwnerGameMetrics,
	writeCachedOwnerGameMetrics
} from '#lib/platform/progression/game-storage.js';
import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import {
	GAME_SESSION_KEY_PREFIX,
	getOwnerGameMetricsKey,
	getOwnerGameStateKey,
	getResilientSessionStorage,
	readRawStorage,
	removeStorageKey,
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

function createGuestStateSyncer<TState>(
	slug: string,
	loadDescriptor: () => Promise<GameSaveDescriptor<TState>>
): (userId: string, options: ClientGuestSyncOptions) => Promise<boolean> {
	return async (userId, { isCurrent, storage: storageOverride }) => {
		const storage = storageOverride ?? getResilientSessionStorage();
		const guestKey = getOwnerGameStateKey(slug, null);
		const legacyKey = `${GAME_SESSION_KEY_PREFIX}${slug}`;
		const rawGuest = readRawStorage(guestKey, storage);
		const rawLegacy = readRawStorage(legacyKey, storage);
		if (!rawGuest && !rawLegacy) {
			return false;
		}

		const descriptor = await loadDescriptor();
		const client = createGameProgressClient(descriptor);
		let localState: TState | null = null;
		if (rawGuest) {
			try {
				localState = descriptor.parse(JSON.parse(rawGuest));
			} catch {
				localState = null;
			}
		} else if (rawLegacy) {
			localState = client.loadLocal(storage);
		}
		if (!localState || !isCurrent()) return false;

		const scopedAccountStorage = createOwnerScopedStorage(storage, userId);
		const merged = await client.syncWithCloud(localState, true, true, scopedAccountStorage, {
			userId,
			isCurrent
		});
		if (!merged || !isCurrent()) return false;

		removeStorageKey(guestKey, storage);
		removeStorageKey(legacyKey, storage);
		removeStorageKey(getOwnerGameMetricsKey(slug, null), storage);
		if (descriptor.extractMetrics) {
			writeCachedOwnerGameMetrics(slug, userId, descriptor.extractMetrics(merged), storage);
		}
		return true;
	};
}

function createSvelteRuntimeEntry<TState>(
	slug: string,
	loadComponent: () => Promise<{ default: Component<{ owner: string | null }> }>,
	loadDescriptor: () => Promise<GameSaveDescriptor<TState>>
): ClientGameRuntimeEntry {
	return {
		slug,
		kind: 'svelte',
		loadComponent,
		loadMetrics: createDescriptorMetricsLoader(slug, loadDescriptor),
		syncGuestState: createGuestStateSyncer(slug, loadDescriptor)
	};
}

function createImperativeRuntimeEntry<TState>(
	slug: string,
	createGame: () => Promise<PlayableGame>,
	loadDescriptor: () => Promise<GameSaveDescriptor<TState>>
): ClientGameRuntimeEntry {
	return {
		slug,
		kind: 'imperative',
		createGame,
		loadMetrics: createDescriptorMetricsLoader(slug, loadDescriptor),
		syncGuestState: createGuestStateSyncer(slug, loadDescriptor)
	};
}

/**
 * Lazy-loaded client runtime map mirroring server/games/registry.ts.
 * Adding a new game only requires adding an entry here and in game-catalog.ts.
 */
const CLIENT_RUNTIME_REGISTRY: Readonly<Record<string, ClientGameRuntimeEntry>> = {
	'kerb-racing': createSvelteRuntimeEntry(
		'kerb-racing',
		() => import('#lib/games/kerb-racing/ui/KerbRacingApp.svelte'),
		async () => (await import('#lib/games/kerb-racing/progression/storage.js')).kerbSaveDescriptor
	),
	'ping-pong': createSvelteRuntimeEntry(
		'ping-pong',
		() => import('#lib/games/ping-pong/ui/PongGame.svelte'),
		async () => (await import('#lib/games/ping-pong/progression/state.js')).pongSaveDescriptor
	),
	'neon-dash': createSvelteRuntimeEntry(
		'neon-dash',
		() => import('#lib/games/neon-dash/ui/NeonDash.svelte'),
		async () => (await import('#lib/games/neon-dash/progression/save.js')).dashSaveDescriptor
	),
	skyhook: createImperativeRuntimeEntry(
		'skyhook',
		async () => (await import('#lib/games/skyhook/renderer/skyhook-game.js')).createSkyhookGame(),
		async () => (await import('#lib/games/skyhook/progression/save.js')).skyhookSaveDescriptor
	),
	pacman: createSvelteRuntimeEntry(
		'pacman',
		() => import('#lib/games/pacman/ui/PacmanGame.svelte'),
		async () => (await import('#lib/games/pacman/progression/save.js')).pacmanSaveDescriptor
	),
	shooter: createImperativeRuntimeEntry(
		'shooter',
		async () => (await import('#lib/games/shooter/renderer/shooter-game.js')).createShooterGame(),
		async () => (await import('#lib/games/shooter/progression/save.js')).shooterSaveDescriptor
	),
	'nebula-dash': createImperativeRuntimeEntry(
		'nebula-dash',
		async () =>
			(await import('#lib/games/nebula-dash/renderer/nebula-game.js')).createNebulaDashGame(),
		async () => (await import('#lib/games/nebula-dash/progression/save.js')).nebulaSaveDescriptor
	),
	'space-waves': createImperativeRuntimeEntry(
		'space-waves',
		async () =>
			(await import('#lib/games/space-waves/renderer/space-waves-game.js')).createSpaceWavesGame(),
		async () =>
			(await import('#lib/games/space-waves/progression/save.js')).spaceWavesSaveDescriptor
	),
	'stack-tower': createImperativeRuntimeEntry(
		'stack-tower',
		async () =>
			(await import('#lib/games/stack-tower/renderer/stack-game.js')).createStackTowerGame(),
		async () =>
			(await import('#lib/games/stack-tower/progression/save.js')).stackTowerSaveDescriptor
	),
	'ricochet-breaker': createImperativeRuntimeEntry(
		'ricochet-breaker',
		async () =>
			(
				await import('#lib/games/ricochet-breaker/renderer/ricochet-game.js')
			).createRicochetBreakerGame(),
		async () =>
			(await import('#lib/games/ricochet-breaker/progression/save.js'))
				.ricochetBreakerSaveDescriptor
	),
	'flip-slice': createImperativeRuntimeEntry(
		'flip-slice',
		async () =>
			(await import('#lib/games/flip-slice/renderer/flip-slice-game.js')).createFlipSliceGame(),
		async () => (await import('#lib/games/flip-slice/progression/save.js')).flipSliceSaveDescriptor
	),
	'torque-trials': createImperativeRuntimeEntry(
		'torque-trials',
		async () =>
			(await import('#lib/games/torque-trials/renderer/torque-game.js')).createTorqueTrialsGame(),
		async () =>
			(await import('#lib/games/torque-trials/progression/save.js')).torqueTrialsSaveDescriptor
	),
	'midnight-apex': createImperativeRuntimeEntry(
		'midnight-apex',
		async () =>
			(await import('#lib/games/midnight-apex/renderer/apex-game.js')).createMidnightApexGame(),
		async () =>
			(await import('#lib/games/midnight-apex/progression/save.js')).midnightApexSaveDescriptor
	)
};

export function getClientGameRuntime(slug: string): ClientGameRuntimeEntry | null {
	return CLIENT_RUNTIME_REGISTRY[slug] ?? null;
}

export function listClientRegisteredSlugs(): string[] {
	return Object.keys(CLIENT_RUNTIME_REGISTRY);
}
