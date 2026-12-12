import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAME_CATALOG } from '#lib/platform/game-catalog.js';
import {
	getClientGameRuntime,
	listClientRegisteredSlugs
} from '#lib/platform/registry/client-registry.js';
import { getGameServerPlugin, listRegisteredGameSlugs } from '#lib/server/games/registry.js';

function collectPlatformSourceFiles(dir: string): string[] {
	const results: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...collectPlatformSourceFiles(fullPath));
		} else if (entry.isFile() && /\.(ts|svelte|js)$/.test(entry.name)) {
			results.push(fullPath);
		}
	}
	return results;
}

describe('Side Quest Client/Server Game Registry Parity', () => {
	it('registers a client runtime and server plugin for every playable game in GAME_CATALOG', () => {
		const playable = GAME_CATALOG.filter((game) => game.status === 'playable' && game.enabled);
		expect(playable.length).toBeGreaterThanOrEqual(3);

		for (const game of playable) {
			const clientEntry = getClientGameRuntime(game.slug);
			const serverPlugin = getGameServerPlugin(game.slug);
			expect(clientEntry).not.toBeNull();
			expect(serverPlugin).not.toBeNull();
			expect(clientEntry?.slug).toBe(game.slug);
			expect(serverPlugin?.slug).toBe(game.slug);
			const staticThumb = join(process.cwd(), 'static', game.thumbnailSrc.replace(/^\//, ''));
			expect(existsSync(staticThumb)).toBe(true);
		}

		expect([...listClientRegisteredSlugs()].sort()).toEqual([...listRegisteredGameSlugs()].sort());
	});

	it('keeps src/lib/platform free of static game imports outside client-registry.ts', () => {
		const platformRoot = join(process.cwd(), 'src/lib/platform');
		const files = collectPlatformSourceFiles(platformRoot);
		const offenders: string[] = [];

		for (const file of files) {
			const normalized = file.replace(/\\/g, '/');
			if (normalized.endsWith('/registry/client-registry.ts')) continue;
			const source = readFileSync(file, 'utf8');
			if (/(#lib\/games\/|\/lib\/games\/|\.\.\/games\/)/.test(source)) {
				offenders.push(normalized);
			}
		}

		expect(offenders).toEqual([]);
	});
});
