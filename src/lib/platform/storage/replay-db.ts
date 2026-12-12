import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const REPLAY_SCHEMA_VERSION = 1;

export interface StoredReplayRecord<TSample> {
	readonly schemaVersion: number;
	readonly key: string;
	readonly ownerId: string;
	readonly gameSlug: string;
	readonly boardKey: string;
	readonly lapTimeSeconds: number;
	readonly updatedAt: number;
	readonly samples: readonly TSample[];
}

const DB_NAME = 'side_quest_replays_v1';
const STORE_NAME = 'replays';
const DB_VERSION = 1;

// Owner-scoped in-memory fallback when IndexedDB is unavailable, blocked, or aborted mid-transaction.
const fallbackReplays = new Map<string, StoredReplayRecord<unknown>>();

function normalizeReplayRecord<TSample>(raw: unknown): StoredReplayRecord<TSample> | null {
	if (!isPlainRecord(raw)) return null;
	if (
		typeof raw.key !== 'string' ||
		typeof raw.ownerId !== 'string' ||
		!raw.ownerId ||
		typeof raw.gameSlug !== 'string' ||
		typeof raw.boardKey !== 'string' ||
		typeof raw.lapTimeSeconds !== 'number' ||
		!Number.isFinite(raw.lapTimeSeconds) ||
		!Array.isArray(raw.samples)
	) {
		return null;
	}
	const updatedAt =
		typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
			? raw.updatedAt
			: Date.now();
	return {
		schemaVersion: REPLAY_SCHEMA_VERSION,
		key: raw.key,
		ownerId: raw.ownerId,
		gameSlug: raw.gameSlug,
		boardKey: raw.boardKey,
		lapTimeSeconds: raw.lapTimeSeconds,
		updatedAt,
		samples: raw.samples as readonly TSample[]
	};
}

function openReplayDb(): Promise<IDBDatabase | null> {
	if (typeof indexedDB === 'undefined') return Promise.resolve(null);
	return new Promise((resolve) => {
		let settled = false;
		const finish = (db: IDBDatabase | null): void => {
			if (settled) return;
			settled = true;
			resolve(db);
		};
		try {
			const req = indexedDB.open(DB_NAME, DB_VERSION);
			req.onupgradeneeded = () => {
				const db = req.result;
				if (!db.objectStoreNames.contains(STORE_NAME)) {
					const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
					store.createIndex('ownerId', 'ownerId', { unique: false });
				}
			};
			req.onsuccess = () => {
				const db = req.result;
				db.onversionchange = () => {
					db.close();
				};
				finish(db);
			};
			req.onerror = () => finish(null);
			req.onblocked = () => finish(null);
		} catch {
			finish(null);
		}
	});
}

export function buildReplayKey(ownerId: string, gameSlug: string, boardKey: string): string {
	return `${ownerId}::${gameSlug}::${boardKey}`;
}

/** Saves best-lap ghost samples in IndexedDB for signed-in accounts, falling back in-tab cleanly. */
export async function saveReplayRecord<TSample>(
	record: Omit<StoredReplayRecord<TSample>, 'key' | 'updatedAt' | 'schemaVersion'> & {
		readonly schemaVersion?: number;
	}
): Promise<boolean> {
	if (!record.ownerId) return false;
	const key = buildReplayKey(record.ownerId, record.gameSlug, record.boardKey);
	const entry: StoredReplayRecord<TSample> = {
		...record,
		schemaVersion: REPLAY_SCHEMA_VERSION,
		key,
		updatedAt: Date.now()
	};

	const db = await openReplayDb();
	if (!db) {
		fallbackReplays.set(key, entry);
		return true;
	}

	return new Promise((resolve) => {
		let settled = false;
		const finish = (ok: boolean): void => {
			if (settled) return;
			settled = true;
			try {
				db.close();
			} catch {
				// Ignore double-close on aborted/closing handles
			}
			resolve(ok);
		};
		try {
			const tx = db.transaction(STORE_NAME, 'readwrite');
			const store = tx.objectStore(STORE_NAME);
			store.put(entry);
			tx.oncomplete = () => {
				fallbackReplays.delete(key);
				finish(true);
			};
			tx.onerror = () => {
				fallbackReplays.set(key, entry);
				finish(true);
			};
			tx.onabort = () => {
				fallbackReplays.set(key, entry);
				finish(true);
			};
		} catch {
			fallbackReplays.set(key, entry);
			finish(true);
		}
	});
}

export async function loadReplayRecord<TSample>(
	ownerId: string,
	gameSlug: string,
	boardKey: string
): Promise<StoredReplayRecord<TSample> | null> {
	if (!ownerId) return null;
	const key = buildReplayKey(ownerId, gameSlug, boardKey);
	const readFallback = (): StoredReplayRecord<TSample> | null =>
		normalizeReplayRecord<TSample>(fallbackReplays.get(key) ?? null);

	const db = await openReplayDb();
	if (!db) return readFallback();

	return new Promise((resolve) => {
		let settled = false;
		const finish = (record: StoredReplayRecord<TSample> | null): void => {
			if (settled) return;
			settled = true;
			try {
				db.close();
			} catch {
				// Ignore double-close on aborted/closing handles
			}
			resolve(record ?? readFallback());
		};
		try {
			const tx = db.transaction(STORE_NAME, 'readonly');
			const req = tx.objectStore(STORE_NAME).get(key);
			req.onsuccess = () => {
				finish(normalizeReplayRecord<TSample>(req.result));
			};
			req.onerror = () => finish(null);
			tx.onabort = () => finish(null);
			tx.onerror = () => finish(null);
		} catch {
			finish(null);
		}
	});
}

export async function clearAccountReplays(ownerId: string): Promise<void> {
	if (!ownerId) return;
	const prefix = `${ownerId}::`;
	for (const key of fallbackReplays.keys()) {
		if (key.startsWith(prefix)) {
			fallbackReplays.delete(key);
		}
	}

	const db = await openReplayDb();
	if (!db) return;
	await new Promise<void>((resolve) => {
		let settled = false;
		const finish = (): void => {
			if (settled) return;
			settled = true;
			try {
				db.close();
			} catch {
				// Ignore double-close on aborted/closing handles
			}
			resolve();
		};
		try {
			const tx = db.transaction(STORE_NAME, 'readwrite');
			const index = tx.objectStore(STORE_NAME).index('ownerId');
			const req = index.openCursor(IDBKeyRange.only(ownerId));
			req.onsuccess = () => {
				const cursor = req.result;
				if (cursor) {
					cursor.delete();
					cursor.continue();
				}
			};
			tx.oncomplete = finish;
			tx.onerror = finish;
			tx.onabort = finish;
		} catch {
			finish();
		}
	});
}
