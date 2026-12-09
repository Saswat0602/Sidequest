import { describe, expect, it } from 'vitest';
import { GAME_CATALOG } from '#lib/platform/game-catalog.js';
import {
	getClientGameRuntime,
	listClientRegisteredSlugs
} from '#lib/platform/registry/client-registry.js';
import { getGameServerPlugin, listRegisteredGameSlugs } from '#lib/server/games/registry.js';

describe('Side Quest Client/Server Game Registry Parity', () => {
	it('registers a client runtime and server plugin for every playable game in GAME_CATALOG', () => {
		const playable = GAME_CATALOG.filter((game) => game.status === 'playable');
		expect(playable.length).toBeGreaterThanOrEqual(3);

		for (const game of playable) {
			const clientEntry = getClientGameRuntime(game.slug);
			const serverPlugin = getGameServerPlugin(game.slug);
			expect(clientEntry).not.toBeNull();
			expect(serverPlugin).not.toBeNull();
			expect(clientEntry?.slug).toBe(game.slug);
			expect(serverPlugin?.slug).toBe(game.slug);
		}

		expect([...listClientRegisteredSlugs()].sort()).toEqual([...listRegisteredGameSlugs()].sort());
	});
});
