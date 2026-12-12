import type {
	GameProgressEnvelope,
	GameSaveDescriptor,
	UnifiedGameMetrics
} from '#lib/platform/progression/types.js';
import {
	createResilientStorage,
	GAME_SESSION_KEY_PREFIX,
	getAccountStorageSuffix,
	getOwnerGameMetricsKey,
	getResilientSessionStorage,
	isPlainRecord,
	readRawStorage,
	removeStorageKey,
	type StorageLike,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

export function createEmptyUnifiedMetrics(): UnifiedGameMetrics {
	return {
		bestScore: null,
		stars: 0,
		unlockedLevel: 1,
		plays: 0,
		lastPlayed: null
	};
}

function parseUnifiedGameMetrics(raw: unknown): UnifiedGameMetrics | null {
	if (!isPlainRecord(raw)) return null;
	const bestScore = raw.bestScore;
	const stars = raw.stars;
	const unlockedLevel = raw.unlockedLevel;
	const plays = raw.plays;
	const lastPlayed = raw.lastPlayed;
	if (bestScore !== null && typeof bestScore !== 'string') return null;
	if (lastPlayed !== null && typeof lastPlayed !== 'string') return null;
	if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 0) return null;
	if (typeof unlockedLevel !== 'number' || !Number.isInteger(unlockedLevel) || unlockedLevel < 0) {
		return null;
	}
	if (typeof plays !== 'number' || !Number.isInteger(plays) || plays < 0) return null;
	return { bestScore, stars, unlockedLevel, plays, lastPlayed };
}

export function readCachedOwnerGameMetrics(
	slug: string,
	ownerId: string | null,
	storage: StorageLike | null = getResilientSessionStorage()
): UnifiedGameMetrics | null {
	const raw = readRawStorage(getOwnerGameMetricsKey(slug, ownerId), storage);
	if (!raw) return null;
	try {
		return parseUnifiedGameMetrics(JSON.parse(raw));
	} catch {
		return null;
	}
}

export function writeCachedOwnerGameMetrics(
	slug: string,
	ownerId: string | null,
	metrics: UnifiedGameMetrics,
	storage: StorageLike | null = getResilientSessionStorage()
): void {
	writeRawStorage(getOwnerGameMetricsKey(slug, ownerId), metrics, storage);
}

export function createOwnerScopedStorage(
	storage: StorageLike | null,
	ownerId: string | null
): StorageLike | null {
	if (!storage) return null;
	const suffix = getAccountStorageSuffix(ownerId);
	return {
		getItem: (key) => readRawStorage(`${key}${suffix}`, storage),
		setItem: (key, value) => {
			storage.setItem(`${key}${suffix}`, value);
		},
		removeItem: (key) => {
			removeStorageKey(`${key}${suffix}`, storage);
		}
	};
}

const explicitStorageFallbacks = new WeakMap<StorageLike, Map<string, string>>();

function getExplicitFallbackMap(storage: StorageLike): Map<string, string> {
	let map = explicitStorageFallbacks.get(storage);
	if (!map) {
		map = new Map<string, string>();
		explicitStorageFallbacks.set(storage, map);
	}
	return map;
}

interface SyncAccount {
	readonly userId: string;
	readonly isCurrent: () => boolean;
}

export interface GameProgressClient<TState> {
	readonly storageKey: string;
	readonly descriptor: GameSaveDescriptor<TState>;
	loadLocal: (storage?: StorageLike | null) => TState;
	saveLocal: (state: TState, storage?: StorageLike | null) => void;
	clearLocal: (storage?: StorageLike | null) => void;
	syncWithCloud: (
		localState: TState | null,
		isAuthenticated: boolean,
		online: boolean,
		storage?: StorageLike | null,
		account?: SyncAccount
	) => Promise<TState | null>;
}

/**
 * Creates a standardized client progression adapter for any Side Quest game.
 * Stores active tab state strictly in sessionStorage (automatically wiped when session closes for guests)
 * and syncs to MongoDB via /api/games/[slug]/state when signed in.
 */
export function createGameProgressClient<TState>(
	descriptor: GameSaveDescriptor<TState>
): GameProgressClient<TState> {
	const storageKey = `${GAME_SESSION_KEY_PREFIX}${descriptor.slug}`;

	const loadLocal = (storage: StorageLike | null = getResilientSessionStorage()): TState => {
		const raw = readRawStorage(storageKey, storage);
		if (!raw) return descriptor.createDefault();
		try {
			const parsed: unknown = JSON.parse(raw);
			return descriptor.parse(parsed);
		} catch {
			return descriptor.createDefault();
		}
	};

	const saveLocal = (
		state: TState,
		storage: StorageLike | null = getResilientSessionStorage()
	): void => {
		writeRawStorage(storageKey, state, storage);
	};

	const clearLocal = (storage: StorageLike | null = getResilientSessionStorage()): void => {
		removeStorageKey(storageKey, storage);
	};

	const syncWithCloud = async (
		localState: TState | null,
		isAuthenticated: boolean,
		online: boolean,
		storage: StorageLike | null = getResilientSessionStorage(),
		account?: SyncAccount
	): Promise<TState | null> => {
		if (!isAuthenticated || !online || typeof fetch === 'undefined') return null;
		const previous = readRawStorage(storageKey, storage);
		try {
			const headers = new Headers();
			if (account) headers.set('X-Sidequest-Account', account.userId);
			if (localState !== null) headers.set('Content-Type', 'application/json');
			const res = await fetch(
				`/api/games/${encodeURIComponent(descriptor.slug)}/state`,
				localState === null
					? { method: 'GET', ...(account ? { headers } : {}) }
					: {
							method: 'PUT',
							headers,
							body: JSON.stringify(localState)
						}
			);
			if (!res.ok) return null;
			const data: unknown = await res.json();
			if (!isPlainRecord(data) || !isPlainRecord(data.envelope)) return null;
			const envelope = data.envelope as unknown as GameProgressEnvelope<unknown>;
			const nextState = descriptor.parse(envelope.state);
			if (account && !account.isCurrent()) return null;
			if (readRawStorage(storageKey, storage) !== previous) return null;
			saveLocal(nextState, storage);
			return nextState;
		} catch {
			return null;
		}
	};

	return {
		storageKey,
		descriptor,
		loadLocal,
		saveLocal,
		clearLocal,
		syncWithCloud
	};
}

export interface AccountStateController<TState> {
	readonly load: () => TState;
	readonly save: (value: TState) => void;
	readonly sync: () => Promise<TState | null>;
}

/**
 * Owner-scoped progression controller with dirty tracking, monotonic version guard,
 * and serialized cloud synchronization. Uses sessionStorage so guest data clears when closed.
 */
export function createAccountStateController<TState>(
	descriptor: GameSaveDescriptor<TState>,
	owner: string | null,
	isCurrent: () => boolean,
	options?: {
		readonly storage?: StorageLike | null;
		readonly online?: () => boolean;
	}
): AccountStateController<TState> {
	const base = createGameProgressClient(descriptor);
	const rawStorage = options?.storage
		? createResilientStorage(() => options.storage ?? null, getExplicitFallbackMap(options.storage))
		: getResilientSessionStorage();
	const isOnline = options?.online ?? (() => true);
	const suffix = getAccountStorageSuffix(owner);
	const dirtyKey = `${base.storageKey}${suffix}/dirty`;
	const scopedStorage = createOwnerScopedStorage(rawStorage, owner);

	let state = base.loadLocal(scopedStorage);
	let dirty = readRawStorage(dirtyKey, rawStorage) === 'true';
	let version = 0;
	let pending: Promise<TState | null> = Promise.resolve(null);

	function cacheMetrics(value: TState): void {
		if (!descriptor.extractMetrics) return;
		writeCachedOwnerGameMetrics(
			descriptor.slug,
			owner,
			descriptor.extractMetrics(value),
			rawStorage
		);
	}

	function save(value: TState): void {
		state = value;
		version += 1;
		base.saveLocal(value, scopedStorage);
		cacheMetrics(value);
		if (owner) {
			dirty = true;
			writeRawStorage(dirtyKey, true, rawStorage);
		}
	}

	async function syncOnce(): Promise<TState | null> {
		if (!owner || !isCurrent() || !isOnline()) return null;
		const snapshotVersion = version;
		const merged = await base.syncWithCloud(dirty ? state : null, true, true, scopedStorage, {
			userId: owner,
			isCurrent: () => isCurrent() && version === snapshotVersion
		});
		if (!merged || version !== snapshotVersion || !isCurrent()) return null;
		dirty = false;
		state = merged;
		cacheMetrics(merged);
		removeStorageKey(dirtyKey, rawStorage);
		return merged;
	}

	return {
		load: () => state,
		save,
		sync: () => {
			pending = pending.then(syncOnce);
			return pending;
		}
	};
}
