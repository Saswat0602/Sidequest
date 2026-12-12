import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatDelta, formatLapTime } from '#lib/games/kerb-racing/game/timing.js';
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
	it('registers a client runtime and lazy server plugin for every playable game in GAME_CATALOG', async () => {
		const playable = GAME_CATALOG.filter((game) => game.status === 'playable' && game.enabled);
		expect(playable.length).toBeGreaterThanOrEqual(3);

		for (const game of playable) {
			const clientEntry = getClientGameRuntime(game.slug);
			const serverPlugin = await getGameServerPlugin(game.slug);
			expect(clientEntry).not.toBeNull();
			expect(serverPlugin).not.toBeNull();
			expect(clientEntry?.slug).toBe(game.slug);
			expect(serverPlugin?.slug).toBe(game.slug);
			const staticThumb = join(process.cwd(), 'static', game.thumbnailSrc.replace(/^\//, ''));
			expect(existsSync(staticThumb)).toBe(true);
		}

		expect([...listClientRegisteredSlugs()].sort()).toEqual([...listRegisteredGameSlugs()].sort());
	});

	it('keeps src/lib/server free of .svelte imports and uses dynamic /games/[slug] without static per-game routes', () => {
		const serverFiles = collectPlatformSourceFiles(join(process.cwd(), 'src/lib/server'));
		const svelteImports: string[] = [];
		for (const file of serverFiles) {
			const source = readFileSync(file, 'utf8');
			if (/\.svelte(\.ts|\.js)?['"]/.test(source)) {
				svelteImports.push(file);
			}
		}
		expect(svelteImports).toEqual([]);

		for (const slug of ['kerb-racing', 'ping-pong', 'neon-dash']) {
			expect(existsSync(join(process.cwd(), 'src/routes/games', slug))).toBe(false);
		}
		const courtSource = readFileSync(
			join(process.cwd(), 'src/lib/games/ping-pong/ui/Court.svelte'),
			'utf8'
		);
		expect(courtSource).not.toContain('svelte/reactivity');
		expect(formatLapTime(65.432)).toBe('01:05.432');
		expect(formatDelta(-0.25)).toBe('-0.25s');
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
