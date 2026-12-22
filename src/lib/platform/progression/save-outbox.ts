import {
	accumulateSaveOperations,
	isSaveStateRevision,
	parseSaveOperations,
	type SaveOperations
} from '#lib/platform/progression/save-operations.js';
import {
	getBrowserLocalStorage,
	getOwnerGameStateKey,
	getResilientSessionStorage,
	isPlainRecord,
	readRawStorage,
	removeStorageKey,
	type StorageLike,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

interface PendingSave {
	readonly schemaVersion: 1;
	readonly revision: string;
	readonly body: string;
	readonly operations?: SaveOperations;
}

export type SaveSyncStatus = 'clear' | 'pending' | 'memory-only';

const fallback = new Map<string, string>();
const listeners = new Set<() => void>();
const uploads = new Map<string, Promise<Record<string, unknown> | null>>();
const SAVE_REQUEST_TIMEOUT_MS = 8_000;

function prefix(owner: string): string {
	return `sq_save_outbox_v1/${encodeURIComponent(owner)}/`;
}

function keyFor(owner: string, slug: string): string {
	return `${prefix(owner)}${encodeURIComponent(slug)}`;
}

function listKeys(owner: string, storage: StorageLike | null): Set<string> {
	const ownerPrefix = prefix(owner);
	const keys = new Set<string>();
	for (const key of fallback.keys()) if (key.startsWith(ownerPrefix)) keys.add(key);
	try {
		const length = storage?.length ?? 0;
		for (let i = 0; i < length; i += 1) {
			const key = storage?.key?.(i);
			if (key?.startsWith(ownerPrefix)) keys.add(key);
		}
	} catch {
		// Retain any readable entries and tab-memory fallback entries.
	}
	return keys;
}

function notify(): void {
	for (const listener of listeners) listener();
}

export function onSaveOutboxChange(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function getSaveSyncStatus(owner: string): SaveSyncStatus {
	const keys = listKeys(owner, getBrowserLocalStorage());
	for (const key of keys) if (fallback.has(key)) return 'memory-only';
	return keys.size > 0 ? 'pending' : 'clear';
}

export function readPendingSave(
	owner: string,
	slug: string,
	storage: StorageLike | null = getBrowserLocalStorage()
): PendingSave | null {
	const key = keyFor(owner, slug);
	const raw = fallback.get(key) ?? readRawStorage(key, storage);
	if (!raw) return null;
	try {
		const entry: unknown = JSON.parse(raw);
		if (
			isPlainRecord(entry) &&
			entry.schemaVersion === 1 &&
			typeof entry.revision === 'string' &&
			typeof entry.body === 'string'
		) {
			const operations = parseSaveOperations(entry.operations);
			return {
				schemaVersion: 1,
				revision: entry.revision,
				body: entry.body,
				...(operations ? { operations } : {})
			};
		}
	} catch {
		return null;
	}
	return null;
}

export function queueAccountSave(
	owner: string,
	slug: string,
	state: unknown,
	storage: StorageLike | null = getBrowserLocalStorage(),
	before?: unknown,
	observedRevision?: number
): void {
	const key = keyFor(owner, slug);
	const previous = readPendingSave(owner, slug, storage);
	let legacy: unknown;
	if (previous && !previous.operations) {
		try {
			legacy = JSON.parse(previous.body);
		} catch {
			// Ignore an unusable legacy record when replacing it with current progress.
		}
	}
	const operations =
		before !== undefined || previous?.operations
			? accumulateSaveOperations(
					slug,
					before ?? state,
					state,
					previous?.operations,
					legacy,
					observedRevision
				)
			: undefined;
	const entry: PendingSave = {
		schemaVersion: 1,
		revision: crypto.randomUUID(),
		body: JSON.stringify(state),
		...(operations ? { operations } : {})
	};
	const raw = JSON.stringify(entry);
	try {
		if (storage) {
			storage.setItem(key, raw);
			fallback.delete(key);
		} else fallback.set(key, raw);
	} catch {
		fallback.set(key, raw);
	}
	notify();
}

export function clearPendingAccountSaves(owner: string): void {
	const storage = getBrowserLocalStorage();
	for (const key of listKeys(owner, storage)) {
		fallback.delete(key);
		removeStorageKey(key, storage);
	}
	notify();
}

async function uploadLatest(
	owner: string,
	slug: string,
	isCurrent: () => boolean,
	local: StorageLike | null,
	session: StorageLike | null
): Promise<Record<string, unknown> | null> {
	if (!isCurrent()) return null;
	const entry = readPendingSave(owner, slug, local);
	if (!entry) return null;
	try {
		const snapshot: unknown = entry.operations ? JSON.parse(entry.body) : null;
		const payload =
			entry.operations && isPlainRecord(snapshot)
				? JSON.stringify({ ...snapshot, _progress: entry.operations })
				: entry.body;
		const response = await fetch(`/api/games/${encodeURIComponent(slug)}/state`, {
			method: 'PUT',
			headers: {
				'Content-Type': 'application/json',
				'X-Sidequest-Account': owner,
				'X-Sidequest-Save-Revision': entry.revision
			},
			body: payload,
			signal: AbortSignal.timeout(SAVE_REQUEST_TIMEOUT_MS)
		});
		if (!response.ok) return null;
		const body: unknown = await response.json();
		if (
			!isPlainRecord(body) ||
			!isPlainRecord(body.envelope) ||
			!isPlainRecord(body.envelope.state)
		)
			return null;
		if (body.envelope.saveRevision !== undefined && body.envelope.saveRevision !== entry.revision)
			return null;
		if (!isCurrent() || readPendingSave(owner, slug, local)?.revision !== entry.revision)
			return null;
		const sessionKey = getOwnerGameStateKey(slug, owner);
		if (readRawStorage(`${sessionKey}/dirty`, session) !== 'true') {
			writeRawStorage(sessionKey, body.envelope.state, session);
			if (isSaveStateRevision(body.envelope.revision)) {
				writeRawStorage(`${sessionKey}/revision`, body.envelope.revision, session);
			}
		}
		const key = keyFor(owner, slug);
		fallback.delete(key);
		removeStorageKey(key, local);
		notify();
		return body.envelope.state;
	} catch {
		return null;
	}
}

export function uploadPendingSave(
	owner: string,
	slug: string,
	isCurrent: () => boolean,
	local: StorageLike | null = getBrowserLocalStorage(),
	session: StorageLike | null = getResilientSessionStorage()
): Promise<Record<string, unknown> | null> {
	const key = keyFor(owner, slug);
	const active = uploads.get(key);
	if (active) return active;
	const upload = uploadLatest(owner, slug, isCurrent, local, session).finally(() =>
		uploads.delete(key)
	);
	uploads.set(key, upload);
	return upload;
}

export async function flushPendingAccountSaves(
	owner: string,
	isCurrent: () => boolean
): Promise<boolean> {
	const local = getBrowserLocalStorage();
	const ownerPrefix = prefix(owner);
	let synced = false;
	for (const key of listKeys(owner, local)) {
		if (!isCurrent()) break;
		try {
			const slug = decodeURIComponent(key.slice(ownerPrefix.length));
			const result = await uploadPendingSave(owner, slug, isCurrent, local);
			synced ||= result !== null;
		} catch {
			// Skip unreadable legacy keys while allowing other games to sync.
		}
	}
	return synced;
}
