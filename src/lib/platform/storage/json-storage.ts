export interface StorageLike {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
	removeItem?: (key: string) => void;
	key?: (index: number) => string | null;
	readonly length?: number;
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

function collectStorageKeys(
	primary: StorageLike | null,
	fallback: ReadonlyMap<string, string>
): string[] {
	const seen = new Set<string>(fallback.keys());
	if (primary && typeof primary.key === 'function' && typeof primary.length === 'number') {
		try {
			const len = primary.length;
			for (let i = 0; i < len; i += 1) {
				const k = primary.key(i);
				if (k) seen.add(k);
			}
		} catch {
			// Ignore primary storage enumeration errors gracefully
		}
	}
	return Array.from(seen);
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
		key: (index: number): string | null =>
			collectStorageKeys(safeGetPrimary(getPrimary), fallback)[index] ?? null,
		get length(): number {
			return collectStorageKeys(safeGetPrimary(getPrimary), fallback).length;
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
	prefix: string,
	storage: StorageLike | null = getResilientSessionStorage()
): void {
	if (!storage || typeof storage.removeItem !== 'function') return;
	try {
		if (typeof storage.key === 'function' && typeof storage.length === 'number') {
			const keys: string[] = [];
			for (let i = 0; i < storage.length; i += 1) {
				const k = storage.key(i);
				if (k && k.startsWith(prefix)) keys.push(k);
			}
			for (const k of keys) {
				storage.removeItem(k);
			}
		}
	} catch {
		// Ignore storage traversal errors gracefully
	}
}
