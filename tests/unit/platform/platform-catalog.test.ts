import { describe, expect, it } from 'vitest';
import { GAME_CATALOG, getGameBySlug } from '#lib/platform/game-catalog.js';
import {
	readRawStorage,
	writeRawStorage,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';

describe('Platform game catalog & storage helpers', () => {
	it('registers playable games with valid slugs and routes', () => {
		expect(GAME_CATALOG.length).toBeGreaterThanOrEqual(1);
		const kerb = getGameBySlug('kerb-racing');
		expect(kerb).not.toBeNull();
		expect(kerb?.status).toBe('playable');
		expect(kerb?.route).toBe('/games/kerb-racing');
		expect(getGameBySlug('unknown-game')).toBeNull();
	});

	it('handles storage read/write and thrown storage exceptions safely', () => {
		const failingStorage: StorageLike = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('quota exceeded');
			}
		};

		expect(readRawStorage('k', failingStorage)).toBeNull();
		expect(() => writeRawStorage('k', { ok: true }, failingStorage)).not.toThrow();

		const store = new Map<string, string>();
		const memStorage: StorageLike = {
			getItem: (k) => store.get(k) ?? null,
			setItem: (k, v) => {
				store.set(k, v);
			}
		};
		writeRawStorage('test_key', { count: 3 }, memStorage);
		expect(readRawStorage('test_key', memStorage)).toBe('{"count":3}');
	});
});
