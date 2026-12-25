import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createAccountStateController,
	createGameProgressClient
} from '#lib/platform/progression/game-storage.js';
import type { GameSaveDescriptor } from '#lib/platform/progression/types.js';
import { readPendingSave } from '#lib/platform/progression/save-outbox.js';
import {
	clearPrefixedStorage,
	createResilientStorage,
	snapshotStorageKeys,
	clearTabSessionMemoryForTest,
	GAME_SESSION_KEY_PREFIX,
	getBrowserSessionStorage,
	getResilientSessionStorage,
	isPlainRecord,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

interface DemoPuzzleState {
	readonly level: number;
	readonly score: number;
}

function createInspectableMemoryStorage(): StorageLike & { keys: () => string[] } {
	const map = new Map<string, string>();
	return {
		getItem: (key) => map.get(key) ?? null,
		setItem: (key, value) => {
			map.set(key, value);
		},
		removeItem: (key) => {
			map.delete(key);
		},
		key: (index) => Array.from(map.keys())[index] ?? null,
		get length() {
			return map.size;
		},
		keys: () => Array.from(map.keys())
	};
}

const demoDescriptor: GameSaveDescriptor<DemoPuzzleState> = {
	slug: 'demo-puzzle',
	schemaVersion: 1,
	createDefault: () => ({ level: 1, score: 0 }),
	parse: (raw) => {
		if (!isPlainRecord(raw)) return { level: 1, score: 0 };
		return {
			level: typeof raw.level === 'number' && raw.level >= 1 ? Math.floor(raw.level) : 1,
			score: typeof raw.score === 'number' && raw.score >= 0 ? Math.floor(raw.score) : 0
		};
	},
	merge: (local, cloud) => ({
		level: Math.max(local.level, cloud.level),
		score: Math.max(local.score, cloud.score)
	}),
	summarize: (state) => `Lvl ${state.level} · ${state.score} pts`
};

describe('Unified Game Progress Client (Guest Session Isolation & SDK)', () => {
	it('stores active game state under sq_game_v1_<slug> in provided session storage and leaves separate persistent storage untouched', () => {
		const sessionStore = createInspectableMemoryStorage();
		const persistentStore = createInspectableMemoryStorage();
		persistentStore.setItem('side_quest_theme', 'night');

		const client = createGameProgressClient(demoDescriptor);
		expect(client.storageKey).toBe(`${GAME_SESSION_KEY_PREFIX}demo-puzzle`);
		expect(client.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });

		client.saveLocal({ level: 4, score: 1250 }, sessionStore);
		expect(client.loadLocal(sessionStore)).toEqual({ level: 4, score: 1250 });
		expect(persistentStore.keys()).toEqual(['side_quest_theme']);
	});

	it('clears all sq_game_v1_ session keys without removing unrelated keys', () => {
		const sessionStore = createInspectableMemoryStorage();
		const kerbClient = createGameProgressClient({
			...demoDescriptor,
			slug: 'kerb-racing'
		});
		const puzzleClient = createGameProgressClient(demoDescriptor);

		kerbClient.saveLocal({ level: 3, score: 900 }, sessionStore);
		puzzleClient.saveLocal({ level: 2, score: 300 }, sessionStore);
		sessionStore.setItem('unrelated_ui_flag', '1');

		clearPrefixedStorage(GAME_SESSION_KEY_PREFIX, sessionStore);

		expect(kerbClient.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });
		expect(puzzleClient.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });
		expect(sessionStore.getItem('unrelated_ui_flag')).toBe('1');
	});

	it('falls back safely when corrupted JSON or invalid types exist in storage', () => {
		const sessionStore = createInspectableMemoryStorage();
		const client = createGameProgressClient(demoDescriptor);
		sessionStore.setItem(client.storageKey, '{not valid json');

		expect(client.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });

		sessionStore.setItem(client.storageKey, JSON.stringify({ level: -5, score: 'bad' }));
		expect(client.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });
	});

	it('restores an existing cloud career with GET on a fresh device', async () => {
		const storage = createInspectableMemoryStorage();
		const client = createGameProgressClient(demoDescriptor);
		const state = { level: 5, score: 250 };
		const fetch = vi
			.spyOn(globalThis, 'fetch')
			.mockResolvedValue(Response.json({ envelope: { state } }));
		try {
			expect(await client.syncWithCloud(null, true, true, storage)).toEqual(state);
			expect(fetch).toHaveBeenCalledWith('/api/games/demo-puzzle/state', { method: 'GET' });
			expect(client.loadLocal(storage)).toEqual(state);
		} finally {
			fetch.mockRestore();
		}
	});

	it('preserves newer local changes while the cloud request is in flight', async () => {
		const storage = createInspectableMemoryStorage();
		const client = createGameProgressClient(demoDescriptor);
		const first = { level: 2, score: 100 };
		const latest = { level: 3, score: 250 };
		client.saveLocal(first, storage);
		const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
			client.saveLocal(latest, storage);
			return Promise.resolve(Response.json({ envelope: { state: first } }));
		});
		try {
			await client.syncWithCloud(first, true, true, storage);
			expect(client.loadLocal(storage)).toEqual(latest);
		} finally {
			fetch.mockRestore();
		}
	});

	it('skips cloud sync when the player is a guest', async () => {
		const sessionStore = createInspectableMemoryStorage();
		const client = createGameProgressClient(demoDescriptor);
		const syncRes = await client.syncWithCloud({ level: 2, score: 100 }, false, true, sessionStore);
		expect(syncRes).toBeNull();
	});

	it('isolates owner-scoped state keys and ignores stale cloud merges when edited concurrently', async () => {
		const sessionStore = createInspectableMemoryStorage();
		const guestCtrl = createAccountStateController(demoDescriptor, null, () => true, {
			storage: sessionStore
		});
		guestCtrl.save({ level: 9, score: 900 });
		expect(sessionStore.getItem('sq_game_v1_demo-puzzle/guest')).not.toBeNull();

		const activeUser = 'user-42';
		const pendingStorage = createInspectableMemoryStorage();
		const userCtrl = createAccountStateController(
			demoDescriptor,
			'user-42',
			() => activeUser === 'user-42',
			{ storage: sessionStore, pendingStorage }
		);

		userCtrl.save({ level: 2, score: 150 });
		const pending = readPendingSave(activeUser, demoDescriptor.slug, pendingStorage);
		expect(pending).not.toBeNull();

		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
			userCtrl.save({ level: 3, score: 400 });
			return Promise.resolve(Response.json({ envelope: { state: { level: 2, score: 150 } } }));
		});
		try {
			const first = userCtrl.sync();
			expect(userCtrl.sync()).toBe(first);
			const synced = await first;
			expect(fetchSpy).toHaveBeenCalledOnce();
			expect(synced).toBeNull();
			expect(userCtrl.load()).toEqual({ level: 3, score: 400 });
			expect(readPendingSave(activeUser, demoDescriptor.slug, pendingStorage)?.revision).not.toBe(
				pending?.revision
			);
		} finally {
			fetchSpy.mockRestore();
		}
	});

	it('restores the newest pending account save in a new tab and retries the same revision after a lost acknowledgement', async () => {
		const persistent = createInspectableMemoryStorage();
		const original = createAccountStateController(demoDescriptor, 'durable-driver', () => true, {
			storage: createInspectableMemoryStorage(),
			pendingStorage: persistent
		});
		const state = { level: 7, score: 900 };
		const cloud = vi
			.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(new Response(null, { status: 503 }));
		try {
			original.save({ level: 2, score: 10 });
			original.save(state);
			expect(persistent.keys()).toHaveLength(1);
			await expect(original.sync()).resolves.toBeNull();
			const pending = readPendingSave('durable-driver', demoDescriptor.slug, persistent);
			expect(pending).not.toBeNull();
			const nextTab = createAccountStateController(demoDescriptor, 'durable-driver', () => true, {
				storage: createInspectableMemoryStorage(),
				pendingStorage: persistent
			});
			const otherAccount = createAccountStateController(
				demoDescriptor,
				'other-driver',
				() => true,
				{
					storage: createInspectableMemoryStorage(),
					pendingStorage: persistent
				}
			);
			expect(nextTab.load()).toEqual(state);
			expect(otherAccount.load()).toEqual(demoDescriptor.createDefault());
			cloud.mockRejectedValueOnce(new TypeError('Lost acknowledgement'));
			await expect(nextTab.sync()).resolves.toBeNull();
			expect(readPendingSave('durable-driver', demoDescriptor.slug, persistent)).toEqual(pending);
			cloud.mockResolvedValueOnce(
				Response.json({ envelope: { state, saveRevision: 'different-revision' } })
			);
			await expect(nextTab.sync()).resolves.toBeNull();
			expect(persistent.keys()).toHaveLength(1);
			cloud.mockResolvedValueOnce(
				Response.json({ envelope: { state, saveRevision: pending?.revision } })
			);
			await expect(nextTab.sync()).resolves.toEqual(state);
			expect(persistent.keys()).toEqual([]);
			for (const [, request] of cloud.mock.calls) {
				const headers = new Headers(request?.headers);
				expect(headers.get('X-Sidequest-Account')).toBe('durable-driver');
				expect(headers.get('X-Sidequest-Save-Revision')).toBe(pending?.revision);
			}
		} finally {
			cloud.mockRestore();
		}
	});

	it('keeps a pending fallback in tab memory when durable storage exceeds quota', () => {
		const persistent = createInspectableMemoryStorage();
		const quotaStorage: StorageLike = {
			...persistent,
			setItem: () => {
				throw new DOMException('Quota exceeded', 'QuotaExceededError');
			}
		};
		const state = { level: 3, score: 45 };
		createAccountStateController(demoDescriptor, 'quota-driver', () => true, {
			storage: createInspectableMemoryStorage(),
			pendingStorage: quotaStorage
		}).save(state);
		expect(persistent.keys()).toEqual([]);
		const remount = createAccountStateController(demoDescriptor, 'quota-driver', () => true, {
			storage: createInspectableMemoryStorage(),
			pendingStorage: quotaStorage
		});
		expect(remount.load()).toEqual(state);
	});

	it('migrates a legacy dirty save once and skips requeue after another tab acknowledges it', async () => {
		const storage = createInspectableMemoryStorage();
		const pendingStorage = createInspectableMemoryStorage();
		const owner = 'legacy-driver';
		const dirtyKey = `sq_game_v1_demo-puzzle/${owner}/dirty`;
		const saved = { level: 4, score: 300 };
		storage.setItem(`sq_game_v1_demo-puzzle/${owner}`, JSON.stringify(saved));
		storage.setItem(dirtyKey, 'true');
		const original = createAccountStateController(demoDescriptor, owner, () => true, {
			storage,
			pendingStorage
		});
		expect(original.load()).toEqual(saved);
		expect(storage.getItem(dirtyKey)).toBeNull();
		const otherTab = createAccountStateController(demoDescriptor, owner, () => true, {
			storage: createInspectableMemoryStorage(),
			pendingStorage
		});
		const cloud = vi
			.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(Response.json({ envelope: { state: saved } }));
		try {
			await expect(otherTab.sync()).resolves.toEqual(saved);
			createAccountStateController(demoDescriptor, owner, () => true, { storage, pendingStorage });
			expect(pendingStorage.keys()).toEqual([]);
		} finally {
			cloud.mockRestore();
		}
	});
});

describe('Blocked & Quota-Limited Session Storage Fallbacks', () => {
	afterEach(() => {
		clearTabSessionMemoryForTest();
		vi.unstubAllGlobals();
	});

	it('guards throwing window.sessionStorage getter and preserves guest/progression state in tab memory across remounts', () => {
		const blockedWindow = {};
		Object.defineProperty(blockedWindow, 'sessionStorage', {
			get() {
				throw new DOMException('Blocked by privacy policy', 'SecurityError');
			}
		});
		vi.stubGlobal('window', blockedWindow);

		expect(getBrowserSessionStorage()).toBeNull();
		const resilient = getResilientSessionStorage();
		expect(resilient).not.toBeNull();

		resilient?.setItem('sq_guest_session_v1', '1');
		expect(resilient?.getItem('sq_guest_session_v1')).toBe('1');

		const mount1 = createAccountStateController(demoDescriptor, null, () => true);
		mount1.save({ level: 7, score: 2100 });

		const mount2 = createAccountStateController(demoDescriptor, null, () => true);
		expect(mount2.load()).toEqual({ level: 7, score: 2100 });

		clearPrefixedStorage(GAME_SESSION_KEY_PREFIX, getResilientSessionStorage());
		const mount3 = createAccountStateController(demoDescriptor, null, () => true);
		expect(mount3.load()).toEqual({ level: 1, score: 0 });
		expect(resilient?.getItem('sq_guest_session_v1')).toBe('1');
	});

	it('survives QuotaExceededError on setItem across remounts without losing latest saves', () => {
		const backing = new Map<string, string>([
			['sq_game_v1_demo-puzzle/guest', '{"level":1,"score":5}']
		]);
		const quotaStorage: StorageLike = {
			getItem: (key) => backing.get(key) ?? null,
			setItem: () => {
				throw new DOMException('Quota exceeded', 'QuotaExceededError');
			},
			removeItem: (key) => {
				backing.delete(key);
			},
			key: (index) => Array.from(backing.keys())[index] ?? null,
			get length() {
				return backing.size;
			}
		};

		const ctrl1 = createAccountStateController(demoDescriptor, null, () => true, {
			storage: quotaStorage
		});
		ctrl1.save({ level: 5, score: 800 });

		const ctrl2 = createAccountStateController(demoDescriptor, null, () => true, {
			storage: quotaStorage
		});
		expect(ctrl2.load()).toEqual({ level: 5, score: 800 });
	});
});

it.each([120, 480])('reads each of %i native keys once during mixed-prefix cleanup', (size) => {
	const primary = createInspectableMemoryStorage();
	for (let i = 0; i < size; i++)
		primary.setItem(['save/guest/', 'metrics/guest/', 'save/member/'][i % 3] + i, 'value');
	const key = vi.fn(primary.key);
	const fallback = new Map([
		['save/guest/0', 'new'],
		['metrics/guest/extra', 'extra'],
		['save/member/extra', 'keep']
	]);
	const storage = createResilientStorage(() => ({ ...primary, length: size, key }), fallback);
	clearPrefixedStorage(['save/guest/', 'metrics/guest/'], storage);
	expect(key).toHaveBeenCalledTimes(size);
	expect(primary.keys()).toHaveLength(size / 3);
	expect(primary.keys().every((name) => name.startsWith('save/member/'))).toBe(true);
	expect([...fallback.keys()]).toEqual(['save/member/extra']);
});

it('preserves fallback visibility when the native length getter throws', () => {
	const primary = createInspectableMemoryStorage();
	Object.defineProperty(primary, 'length', {
		get() {
			throw new Error('blocked');
		}
	});
	const storage = createResilientStorage(
		() => primary,
		new Map([
			['guest/1', 'value'],
			['member/1', 'keep']
		])
	);
	clearPrefixedStorage('guest/', storage);
	expect(snapshotStorageKeys(storage)).toEqual(['member/1']);
});

it('applyAuthoritativeState updates load(), storage, metrics, and revision without PUT /state and cancels stale syncs', async () => {
	const storage = createInspectableMemoryStorage();
	const pendingStorage = createInspectableMemoryStorage();
	const extractMetrics = (s: DemoPuzzleState) => ({
		bestScore: String(s.score),
		stars: 1,
		unlockedLevel: s.level,
		plays: 1,
		lastPlayed: null
	});
	const ctrl = createAccountStateController(
		{ ...demoDescriptor, slug: 'nebula-dash', extractMetrics },
		'pilot-1',
		() => true,
		{ storage, pendingStorage }
	);
	const stale = Promise.withResolvers<Response>();
	const started = Promise.withResolvers<void>();
	const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
		started.resolve();
		return stale.promise;
	});
	try {
		const syncPromise = ctrl.sync();
		await started.promise;
		const next: DemoPuzzleState = { level: 6, score: 4200 };
		ctrl.applyAuthoritativeState(next, 7);
		expect(ctrl.load()).toEqual(next);
		expect(storage.getItem('sq_game_v1_nebula-dash/pilot-1')).toBe(JSON.stringify(next));
		expect(storage.getItem('sq_game_v1_nebula-dash/pilot-1/revision')).toBe('7');
		expect(storage.getItem('sq_game_metrics_v1_nebula-dash/pilot-1')).toContain(
			'"unlockedLevel":6'
		);
		expect(pendingStorage.keys()).toEqual([]);
		expect(fetchSpy).toHaveBeenCalledTimes(1);
		expect(fetchSpy).toHaveBeenCalledWith(
			'/api/games/nebula-dash/state',
			expect.objectContaining({ method: 'GET' })
		);
		stale.resolve(Response.json({ envelope: { state: { level: 2, score: 50 }, revision: 2 } }));
		await expect(syncPromise).resolves.toBeNull();
		expect(ctrl.load()).toEqual(next);
		expect(storage.getItem('sq_game_v1_nebula-dash/pilot-1/revision')).toBe('7');
		ctrl.applyAuthoritativeState({ level: 7, score: 5000 });
		expect(storage.getItem('sq_game_v1_nebula-dash/pilot-1/revision')).toBe('7');
		ctrl.save({ level: 7, score: 5100 });
		expect(
			readPendingSave('pilot-1', 'nebula-dash', pendingStorage)?.operations?.baseRevision
		).toBe(7);
	} finally {
		fetchSpy.mockRestore();
	}
});
