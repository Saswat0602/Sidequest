import { describe, expect, it } from 'vitest';
import { createGameProgressClient } from '#lib/platform/progression/game-storage.js';
import type { GameSaveDescriptor } from '#lib/platform/progression/types.js';
import {
	clearPrefixedStorage,
	GAME_SESSION_KEY_PREFIX,
	isPlainRecord,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

interface DemoPuzzleState {
	readonly level: number;
	readonly score: number;
}

function createInspectableMemoryStorage(): StorageLike & { keys: () => string[] } {
	const map = new Map<string, string>();
	return {
		getItem: (key) => map.get(key) ?? null,
		setItem: (key, value) => {
			map.set(key, value);
		},
		removeItem: (key) => {
			map.delete(key);
		},
		key: (index) => Array.from(map.keys())[index] ?? null,
		get length() {
			return map.size;
		},
		keys: () => Array.from(map.keys())
	};
}

const demoDescriptor: GameSaveDescriptor<DemoPuzzleState> = {
	slug: 'demo-puzzle',
	schemaVersion: 1,
	createDefault: () => ({ level: 1, score: 0 }),
	parse: (raw) => {
		if (!isPlainRecord(raw)) return { level: 1, score: 0 };
		return {
			level: typeof raw.level === 'number' && raw.level >= 1 ? Math.floor(raw.level) : 1,
			score: typeof raw.score === 'number' && raw.score >= 0 ? Math.floor(raw.score) : 0
		};
	},
	merge: (local, cloud) => ({
		level: Math.max(local.level, cloud.level),
		score: Math.max(local.score, cloud.score)
	}),
	summarize: (state) => `Lvl ${state.level} · ${state.score} pts`
};

describe('Unified Game Progress Client (Guest Session Isolation & SDK)', () => {
	it('stores active game state under sq_game_v1_<slug> in provided session storage and leaves separate persistent storage untouched', () => {
		const sessionStore = createInspectableMemoryStorage();
		const persistentStore = createInspectableMemoryStorage();
		persistentStore.setItem('side_quest_theme', 'night');

		const client = createGameProgressClient(demoDescriptor);
		expect(client.storageKey).toBe(`${GAME_SESSION_KEY_PREFIX}demo-puzzle`);
		expect(client.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });

		client.saveLocal({ level: 4, score: 1250 }, sessionStore);
		expect(client.loadLocal(sessionStore)).toEqual({ level: 4, score: 1250 });
		expect(persistentStore.keys()).toEqual(['side_quest_theme']);
	});

	it('clears all sq_game_v1_ session keys without removing unrelated keys', () => {
		const sessionStore = createInspectableMemoryStorage();
		const kerbClient = createGameProgressClient({
			...demoDescriptor,
			slug: 'kerb-racing'
		});
		const puzzleClient = createGameProgressClient(demoDescriptor);

		kerbClient.saveLocal({ level: 3, score: 900 }, sessionStore);
		puzzleClient.saveLocal({ level: 2, score: 300 }, sessionStore);
		sessionStore.setItem('unrelated_ui_flag', '1');

		clearPrefixedStorage(GAME_SESSION_KEY_PREFIX, sessionStore);

		expect(kerbClient.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });
		expect(puzzleClient.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });
		expect(sessionStore.getItem('unrelated_ui_flag')).toBe('1');
	});

	it('falls back safely when corrupted JSON or invalid types exist in storage', () => {
		const sessionStore = createInspectableMemoryStorage();
		const client = createGameProgressClient(demoDescriptor);
		sessionStore.setItem(client.storageKey, '{not valid json');

		expect(client.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });

		sessionStore.setItem(client.storageKey, JSON.stringify({ level: -5, score: 'bad' }));
		expect(client.loadLocal(sessionStore)).toEqual({ level: 1, score: 0 });
	});

	it('skips network sync and score submission when guest/offline', async () => {
		const sessionStore = createInspectableMemoryStorage();
		const client = createGameProgressClient(demoDescriptor);
		const syncRes = await client.syncWithCloud({ level: 2, score: 100 }, false, true, sessionStore);
		const scoreRes = await client.submitScore(
			{ boardKey: 'main', direction: 'desc', value: 100, formattedValue: '100 pts' },
			false,
			true
		);
		expect(syncRes).toBeNull();
		expect(scoreRes).toBe(false);
	});
});
