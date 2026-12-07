export interface StorageLike {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getBrowserLocalStorage(): StorageLike | null {
	return typeof window !== 'undefined' ? window.localStorage : null;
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

