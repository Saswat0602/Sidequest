export interface StoredReplayRecord<TSample> {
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

function openReplayDb(): Promise<IDBDatabase | null> {
	if (typeof indexedDB === 'undefined') return Promise.resolve(null);
	return new Promise((resolve) => {
		try {
			const req = indexedDB.open(DB_NAME, DB_VERSION);
			req.onupgradeneeded = () => {
				const db = req.result;
				if (!db.objectStoreNames.contains(STORE_NAME)) {
					const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
					store.createIndex('ownerId', 'ownerId', { unique: false });
				}
			};
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => resolve(null);
		} catch {
			resolve(null);
		}
	});
}

export function buildReplayKey(ownerId: string, gameSlug: string, boardKey: string): string {
	return `${ownerId}::${gameSlug}::${boardKey}`;
}

/** Saves best-lap ghost samples in IndexedDB for signed-in accounts only. */
export async function saveReplayRecord<TSample>(
	record: Omit<StoredReplayRecord<TSample>, 'key' | 'updatedAt'>
): Promise<boolean> {
	if (!record.ownerId) return false;
	const db = await openReplayDb();
	if (!db) return false;
	const key = buildReplayKey(record.ownerId, record.gameSlug, record.boardKey);
	return new Promise((resolve) => {
		try {
			const tx = db.transaction(STORE_NAME, 'readwrite');
			const store = tx.objectStore(STORE_NAME);
			store.put({
				...record,
				key,
				updatedAt: Date.now()
			});
			tx.oncomplete = () => {
				db.close();
				resolve(true);
			};
			tx.onerror = () => {
				db.close();
				resolve(false);
			};
		} catch {
			db.close();
			resolve(false);
		}
	});
}

export async function loadReplayRecord<TSample>(
	ownerId: string,
	gameSlug: string,
	boardKey: string
): Promise<StoredReplayRecord<TSample> | null> {
	if (!ownerId) return null;
	const db = await openReplayDb();
	if (!db) return null;
	const key = buildReplayKey(ownerId, gameSlug, boardKey);
	return new Promise((resolve) => {
		try {
			const tx = db.transaction(STORE_NAME, 'readonly');
			const req = tx.objectStore(STORE_NAME).get(key);
			req.onsuccess = () => {
				const result = req.result as StoredReplayRecord<TSample> | undefined;
				db.close();
				resolve(result ?? null);
			};
			req.onerror = () => {
				db.close();
				resolve(null);
			};
		} catch {
			db.close();
			resolve(null);
		}
	});
}

export async function clearAccountReplays(ownerId: string): Promise<void> {
	if (!ownerId) return;
	const db = await openReplayDb();
	if (!db) return;
	await new Promise<void>((resolve) => {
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
			tx.oncomplete = () => {
				db.close();
				resolve();
			};
			tx.onerror = () => {
				db.close();
				resolve();
			};
		} catch {
			db.close();
			resolve();
		}
	});
}
