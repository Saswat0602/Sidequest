export interface StorageLike {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
	removeItem?: (key: string) => void;
	key?: (index: number) => string | null;
	readonly length?: number;
	snapshotKeys?: () => readonly string[];
}

export const GAME_SESSION_KEY_PREFIX = 'sq_game_v1_';
export const GAME_METRICS_KEY_PREFIX = 'sq_game_metrics_v1_';

export function getAccountStorageSuffix(ownerId: string | null): string {
	return ownerId ? `/${encodeURIComponent(ownerId)}` : '/guest';
}

export function getOwnerGameStateKey(slug: string, ownerId: string | null): string {
	return `${GAME_SESSION_KEY_PREFIX}${slug}${getAccountStorageSuffix(ownerId)}`;
}

export function getOwnerGameMetricsKey(slug: string, ownerId: string | null): string {
	return `${GAME_METRICS_KEY_PREFIX}${slug}${getAccountStorageSuffix(ownerId)}`;
}

const tabSessionMemory = new Map<string, string>();

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getBrowserLocalStorage(): StorageLike | null {
	try {
		return typeof window !== 'undefined' ? window.localStorage : null;
	} catch {
		return null;
	}
}

export function getBrowserSessionStorage(): StorageLike | null {
	try {
		return typeof window !== 'undefined' ? window.sessionStorage : null;
	} catch {
		return null;
	}
}

export function snapshotStorageKeys(
	primary: StorageLike | null,
	fallback?: ReadonlyMap<string, string>
): string[] {
	const keys = new Set(fallback?.keys());
	try {
		if (primary?.snapshotKeys) {
			for (const key of primary.snapshotKeys()) keys.add(key);
		} else if (primary?.key) {
			const length = primary.length ?? 0;
			for (let index = 0; index < length; index++) {
				const key = primary.key(index);
				if (key !== null) keys.add(key);
			}
		}
	} catch {
		// Keep fallback entries and any primary keys enumerated before access failed.
	}
	return [...keys];
}

function safeGetPrimary(getPrimary: () => StorageLike | null): StorageLike | null {
	try {
		return getPrimary();
	} catch {
		return null;
	}
}

/**
 * Wraps a primary StorageLike with an in-memory fallback Map so blocked getters
 * or quota errors keep tab-scoped state alive across remounts without throwing.
 */
export function createResilientStorage(
	getPrimary: () => StorageLike | null,
	fallback: Map<string, string> = tabSessionMemory
): StorageLike {
	return {
		getItem: (key: string): string | null => {
			if (fallback.has(key)) return fallback.get(key) ?? null;
			try {
				const primary = getPrimary();
				return primary ? primary.getItem(key) : null;
			} catch {
				return null;
			}
		},
		setItem: (key: string, value: string): void => {
			try {
				const primary = getPrimary();
				if (primary) {
					primary.setItem(key, value);
					fallback.delete(key);
					return;
				}
			} catch {
				// Fall back to in-memory tab storage on SecurityError or QuotaExceededError
			}
			fallback.set(key, value);
		},
		removeItem: (key: string): void => {
			fallback.delete(key);
			try {
				const primary = getPrimary();
				if (primary && typeof primary.removeItem === 'function') {
					primary.removeItem(key);
				}
			} catch {
				// Ignore primary storage removal errors gracefully
			}
		},
		snapshotKeys: () => snapshotStorageKeys(safeGetPrimary(getPrimary), fallback),
		key: (index: number): string | null =>
			snapshotStorageKeys(safeGetPrimary(getPrimary), fallback)[index] ?? null,
		get length(): number {
			return snapshotStorageKeys(safeGetPrimary(getPrimary), fallback).length;
		}
	};
}

const resilientBrowserSessionStorage = createResilientStorage(getBrowserSessionStorage);

/**
 * Returns browser sessionStorage backed by tab-scoped memory when sessionStorage is blocked or full.
 */
export function getResilientSessionStorage(): StorageLike | null {
	return typeof window !== 'undefined' ? resilientBrowserSessionStorage : null;
}

export function clearTabSessionMemoryForTest(): void {
	tabSessionMemory.clear();
}

export function readRawStorage(
	key: string,
	storage: StorageLike | null = getBrowserLocalStorage()
): string | null {
	if (!storage) return null;
	try {
		return storage.getItem(key);
	} catch {
		return null;
	}
}

export function writeRawStorage(
	key: string,
	payload: unknown,
	storage: StorageLike | null = getBrowserLocalStorage()
): void {
	if (!storage) return;
	try {
		storage.setItem(key, JSON.stringify(payload));
	} catch {
		// Ignore quota or private-browsing storage errors gracefully
	}
}

export function removeStorageKey(
	key: string,
	storage: StorageLike | null = getResilientSessionStorage()
): void {
	if (!storage || typeof storage.removeItem !== 'function') return;
	try {
		storage.removeItem(key);
	} catch {
		// Ignore private-browsing storage errors gracefully
	}
}

export function clearPrefixedStorage(
	prefix: string | readonly string[],
	storage: StorageLike | null = getResilientSessionStorage()
): void {
	if (!storage?.removeItem) return;
	const prefixes = typeof prefix === 'string' ? [prefix] : prefix;
	for (const key of snapshotStorageKeys(storage)) {
		if (prefixes.some((value) => key.startsWith(value))) removeStorageKey(key, storage);
	}
}
