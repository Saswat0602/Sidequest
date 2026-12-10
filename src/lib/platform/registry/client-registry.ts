import type { ClientGameRuntimeEntry } from '#lib/platform/engine/types.js';
import { createGameProgressClient } from '#lib/platform/progression/game-storage.js';
import { getResilientSessionStorage, readRawStorage } from '#lib/platform/storage/json-storage.js';

/**
 * Lazy-loaded client runtime map mirroring server/games/registry.ts.
 * Adding a new game only requires adding an entry here and in game-catalog.ts.
 */
const CLIENT_RUNTIME_REGISTRY: Readonly<Record<string, ClientGameRuntimeEntry>> = {
	'kerb-racing': {
		slug: 'kerb-racing',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/kerb-racing/ui/KerbRacingApp.svelte'),
		loadMetrics: async () => {
			const [{ extractKerbMetrics, kerbProgressClient }, { TRACK_CATALOG }] = await Promise.all([
				import('#lib/games/kerb-racing/progression/storage.js'),
				import('#lib/games/kerb-racing/track/catalog.js')
			]);
			return extractKerbMetrics(kerbProgressClient.loadLocal(), TRACK_CATALOG);
		}
	},
	'ping-pong': {
		slug: 'ping-pong',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/ping-pong/ui/PongGame.svelte'),
		loadMetrics: async (ownerId) => {
			const { extractPongMetrics, parseSave } =
				await import('#lib/games/ping-pong/progression/state.js');
			const raw = readRawStorage(
				'sq_game_v1_ping-pong/' + (ownerId ?? 'guest'),
				getResilientSessionStorage()
			);
			if (!raw) return extractPongMetrics(parseSave({}));
			try {
				return extractPongMetrics(parseSave(JSON.parse(raw)));
			} catch {
				return extractPongMetrics(parseSave({}));
			}
		}
	},
	'neon-dash': {
		slug: 'neon-dash',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/neon-dash/ui/NeonDash.svelte'),
		loadMetrics: async () => {
			const { dashSaveDescriptor, extractDashMetrics } =
				await import('#lib/games/neon-dash/progression/save.js');
			const client = createGameProgressClient(dashSaveDescriptor);
			return extractDashMetrics(client.loadLocal());
		}
	}
};

export function getClientGameRuntime(slug: string): ClientGameRuntimeEntry | null {
	return CLIENT_RUNTIME_REGISTRY[slug] ?? null;
}

export function listClientRegisteredSlugs(): string[] {
	return Object.keys(CLIENT_RUNTIME_REGISTRY);
}
