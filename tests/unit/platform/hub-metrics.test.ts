import { describe, expect, it, vi } from 'vitest';
import { kerbSaveDescriptor } from '#lib/games/kerb-racing/progression/storage.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { dashSaveDescriptor } from '#lib/games/neon-dash/progression/save.js';
import { pongSaveDescriptor } from '#lib/games/ping-pong/progression/state.js';
import {
	createAccountStateController,
	readCachedOwnerGameMetrics
} from '#lib/platform/progression/game-storage.js';
import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
import {
	clearPrefixedStorage,
	GAME_METRICS_KEY_PREFIX,
	GAME_SESSION_KEY_PREFIX,
	getOwnerGameMetricsKey,
	getOwnerGameStateKey,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

function createMemoryStorage(): { storage: StorageLike; data: Map<string, string> } {
	const data = new Map<string, string>();
	const storage: StorageLike = {
		getItem: (key) => data.get(key) ?? null,
		setItem: (key, value) => {
			data.set(key, value);
		},
		removeItem: (key) => {
			data.delete(key);
		},
		key: (index) => Array.from(data.keys())[index] ?? null,
		get length() {
			return data.size;
		}
	};
	return { storage, data };
}

describe('Owner-scoped Hub metrics caching & runtime loadMetrics', () => {
	it('returns empty metrics on unplayed storage without writing cache entries', async () => {
		const { storage, data } = createMemoryStorage();
		for (const slug of ['kerb-racing', 'ping-pong', 'neon-dash', 'skyhook', 'pacman'] as const) {
			const entry = getClientGameRuntime(slug);
			const metrics = await entry?.loadMetrics?.(null, storage);
			expect(metrics).toEqual({
				bestScore: null,
				stars: 0,
				unlockedLevel: 1,
				plays: 0,
				lastPlayed: null
			});
		}
		expect(data.size).toBe(0);
	});

	it('isolates guest and encoded ownerId metrics for kerb-racing, ping-pong, and neon-dash', async () => {
		const { storage } = createMemoryStorage();

		const kerbGuest = createAccountStateController(kerbSaveDescriptor, null, () => true, {
			storage
		});
		const kerbUserA = createAccountStateController(
			kerbSaveDescriptor,
			'user/a@example.com',
			() => true,
			{ storage }
		);
		const kerbBase = kerbSaveDescriptor.createDefault();
		kerbGuest.save({
			...kerbBase,
			records: {
				...kerbBase.records,
				'club-circuit': { bestLapSeconds: 41.5, medal: 'gold', completedLaps: 2 }
			}
		});
		kerbUserA.save({
			...kerbBase,
			records: {
				...kerbBase.records,
				'club-circuit': { bestLapSeconds: 58.25, medal: 'bronze', completedLaps: 1 }
			}
		});

		const dashGuest = createAccountStateController(dashSaveDescriptor, null, () => true, {
			storage
		});
		dashGuest.save({
			...dashSaveDescriptor.createDefault(),
			records: {
				...dashSaveDescriptor.createDefault().records,
				'neon-pulse': 72,
				'gravity-shift': 0
			}
		});

		const pongUserB = createAccountStateController(pongSaveDescriptor, 'user-b', () => true, {
			storage
		});
		pongUserB.save(
			pongSaveDescriptor.parse({
				bestRally: 14,
				winIds: ['0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210']
			})
		);

		const kerbGuestMetrics = await getClientGameRuntime('kerb-racing')?.loadMetrics?.(
			null,
			storage
		);
		const kerbUserAMetrics = await getClientGameRuntime('kerb-racing')?.loadMetrics?.(
			'user/a@example.com',
			storage
		);
		const kerbUserBMetrics = await getClientGameRuntime('kerb-racing')?.loadMetrics?.(
			'user-b',
			storage
		);
		expect(kerbGuestMetrics?.bestScore).toBe('00:41.500');
		expect(kerbGuestMetrics?.stars).toBe(3);
		expect(kerbGuestMetrics?.plays).toBe(2);
		expect(kerbUserAMetrics?.bestScore).toBe('00:58.250');
		expect(kerbUserAMetrics?.stars).toBe(1);
		expect(kerbUserBMetrics?.plays).toBe(0);
		expect(kerbUserBMetrics?.bestScore).toBeNull();

		const dashGuestMetrics = await getClientGameRuntime('neon-dash')?.loadMetrics?.(null, storage);
		const dashUserAMetrics = await getClientGameRuntime('neon-dash')?.loadMetrics?.(
			'user/a@example.com',
			storage
		);
		expect(dashGuestMetrics?.bestScore).toBe('72%');
		expect(dashGuestMetrics?.stars).toBe(2);
		expect(dashUserAMetrics?.bestScore).toBeNull();

		const pongUserBMetrics = await getClientGameRuntime('ping-pong')?.loadMetrics?.(
			'user-b',
			storage
		);
		const pongGuestMetrics = await getClientGameRuntime('ping-pong')?.loadMetrics?.(null, storage);
		expect(pongUserBMetrics?.bestScore).toBe('14 rally');
		expect(pongUserBMetrics?.plays).toBe(2);
		expect(pongGuestMetrics?.plays).toBe(0);

		expect(TRACK_CATALOG.length).toBeGreaterThanOrEqual(3);
	});

	it('backfills cached metrics from legacy raw state and clears both prefixes on sign-out', async () => {
		const { storage, data } = createMemoryStorage();
		const stateKey = getOwnerGameStateKey('neon-dash', 'legacy-user');
		const metricsKey = getOwnerGameMetricsKey('neon-dash', 'legacy-user');

		data.set(
			stateKey,
			JSON.stringify({
				schemaVersion: 1,
				records: { 'neon-pulse': 100, 'gravity-shift': 40 }
			})
		);
		expect(readCachedOwnerGameMetrics('neon-dash', 'legacy-user', storage)).toBeNull();

		const loaded = await getClientGameRuntime('neon-dash')?.loadMetrics?.('legacy-user', storage);
		expect(loaded?.bestScore).toBe('100%');
		expect(loaded?.stars).toBe(4);
		expect(loaded?.unlockedLevel).toBe(2);
		expect(readCachedOwnerGameMetrics('neon-dash', 'legacy-user', storage)).toEqual(loaded);

		// Warm cache serves lightweight Hub metrics directly without touching raw state payload
		data.set(stateKey, '{corrupt-raw-state-if-parsed');
		const fromCache = await getClientGameRuntime('neon-dash')?.loadMetrics?.(
			'legacy-user',
			storage
		);
		expect(fromCache).toEqual(loaded);

		// Corrupt cache triggers clean fallback to raw state recovery
		data.set(
			stateKey,
			JSON.stringify({
				schemaVersion: 1,
				records: { 'neon-pulse': 100, 'gravity-shift': 40 }
			})
		);
		data.set(metricsKey, '{bad-json');
		const recovered = await getClientGameRuntime('neon-dash')?.loadMetrics?.(
			'legacy-user',
			storage
		);
		expect(recovered?.bestScore).toBe('100%');

		clearPrefixedStorage(GAME_SESSION_KEY_PREFIX, storage);
		clearPrefixedStorage(GAME_METRICS_KEY_PREFIX, storage);
		expect(data.size).toBe(0);
	});

	it('migrates guest saves lazily via client-registry syncGuestState and skips when no guest save exists', async () => {
		const { storage, data } = createMemoryStorage();
		const fetchMock = vi.fn<typeof fetch>();
		const originalFetch = globalThis.fetch;
		globalThis.fetch = fetchMock;

		try {
			const noGuestResult = await getClientGameRuntime('ping-pong')?.syncGuestState?.('alice', {
				isCurrent: () => true,
				storage
			});
			expect(noGuestResult).toBe(false);
			expect(fetchMock).not.toHaveBeenCalled();

			const guestSave = pongSaveDescriptor.parse({
				bestRally: 11,
				winIds: ['0123456789abcdef0123456789abcdef']
			});
			data.set(getOwnerGameStateKey('ping-pong', null), JSON.stringify(guestSave));
			data.set(
				getOwnerGameMetricsKey('ping-pong', null),
				JSON.stringify(pongSaveDescriptor.extractMetrics?.(guestSave))
			);

			fetchMock.mockResolvedValue(
				new Response(
					JSON.stringify({
						online: true,
						envelope: {
							gameSlug: 'ping-pong',
							schemaVersion: 1,
							resumeSummary: '1 solo wins · Best rally 11',
							updatedAt: '2026-01-01T00:00:00.000Z',
							state: guestSave
						}
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				)
			);

			const synced = await getClientGameRuntime('ping-pong')?.syncGuestState?.('alice', {
				isCurrent: () => true,
				storage
			});
			expect(synced).toBe(true);
			expect(fetchMock).toHaveBeenCalledTimes(1);
			expect(data.has(getOwnerGameStateKey('ping-pong', null))).toBe(false);
			expect(data.has(getOwnerGameMetricsKey('ping-pong', null))).toBe(false);
			expect(readCachedOwnerGameMetrics('ping-pong', 'alice', storage)).toEqual({
				bestScore: '11 rally',
				stars: 1,
				unlockedLevel: 1,
				plays: 1,
				lastPlayed: null
			});
		} finally {
			globalThis.fetch = originalFetch;
		}
	});
});
