import type {
	GameProgressEnvelope,
	GameSaveDescriptor,
	GameScoreSubmission
} from '#lib/platform/progression/types.js';
import {
	GAME_SESSION_KEY_PREFIX,
	getBrowserSessionStorage,
	isPlainRecord,
	readRawStorage,
	removeStorageKey,
	type StorageLike,
	writeRawStorage
} from '#lib/platform/storage/json-storage.js';

export interface GameProgressClient<TState> {
	readonly storageKey: string;
	readonly descriptor: GameSaveDescriptor<TState>;
	loadLocal: (storage?: StorageLike | null) => TState;
	saveLocal: (state: TState, storage?: StorageLike | null) => void;
	clearLocal: (storage?: StorageLike | null) => void;
	syncWithCloud: (
		localState: TState,
		isAuthenticated: boolean,
		online: boolean,
		storage?: StorageLike | null
	) => Promise<TState | null>;
	submitScore: (
		submission: GameScoreSubmission,
		isAuthenticated: boolean,
		online: boolean
	) => Promise<boolean>;
}

/**
 * Creates a standardized client progression & leaderboard adapter for any Side Quest game.
 * Stores active tab state strictly in sessionStorage (automatically wiped when session closes for guests)
 * and syncs to MongoDB via /api/games/[slug]/state & /scores when signed in.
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
		localState: TState,
		isAuthenticated: boolean,
		online: boolean,
		storage: StorageLike | null = getBrowserSessionStorage()
	): Promise<TState | null> => {
		if (!isAuthenticated || !online || typeof fetch === 'undefined') return null;
		try {
			const res = await fetch(`/api/games/${encodeURIComponent(descriptor.slug)}/state`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(localState)
			});
			if (!res.ok) return null;
			const data: unknown = await res.json();
			if (!isPlainRecord(data) || !isPlainRecord(data.envelope)) return null;
			const envelope = data.envelope as unknown as GameProgressEnvelope<unknown>;
			const nextState = descriptor.parse(envelope.state);
			saveLocal(nextState, storage);
			return nextState;
		} catch {
			return null;
		}
	};

	const submitScore = async (
		submission: GameScoreSubmission,
		isAuthenticated: boolean,
		online: boolean
	): Promise<boolean> => {
		if (!isAuthenticated || !online || typeof fetch === 'undefined') return false;
		try {
			const res = await fetch(`/api/games/${encodeURIComponent(descriptor.slug)}/scores`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(submission)
			});
			return res.ok;
		} catch {
			return false;
		}
	};

	return {
		storageKey,
		descriptor,
		loadLocal,
		saveLocal,
		clearLocal,
		syncWithCloud,
		submitScore
	};
}

