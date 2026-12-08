import type { GameProgressEnvelope, GameSaveDescriptor } from '#lib/platform/progression/types.js';
import {
	GAME_SESSION_KEY_PREFIX,
	getBrowserSessionStorage,
	isPlainRecord,
	readRawStorage,
	removeStorageKey,
	type StorageLike,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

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

	const loadLocal = (storage: StorageLike | null = getBrowserSessionStorage()): TState => {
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
		storage: StorageLike | null = getBrowserSessionStorage()
	): void => {
		writeRawStorage(storageKey, state, storage);
	};

	const clearLocal = (storage: StorageLike | null = getBrowserSessionStorage()): void => {
		removeStorageKey(storageKey, storage);
	};

	const syncWithCloud = async (
		localState: TState | null,
		isAuthenticated: boolean,
		online: boolean,
		storage: StorageLike | null = getBrowserSessionStorage(),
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
