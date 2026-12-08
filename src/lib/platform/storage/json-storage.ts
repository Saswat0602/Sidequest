export interface StorageLike {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
	removeItem?: (key: string) => void;
	key?: (index: number) => string | null;
	readonly length?: number;
}

export const GAME_SESSION_KEY_PREFIX = 'sq_game_v1_';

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
	return typeof window !== 'undefined' ? window.sessionStorage : null;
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
	storage: StorageLike | null = getBrowserSessionStorage()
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
	storage: StorageLike | null = getBrowserSessionStorage()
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
