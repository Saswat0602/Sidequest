import type { ClientGameRuntimeEntry } from '#lib/platform/engine/types.js';

/**
 * Lazy-loaded client runtime map mirroring server/games/registry.ts.
 * Adding a new game only requires adding an entry here and in game-catalog.ts.
 */
const CLIENT_RUNTIME_REGISTRY: Readonly<Record<string, ClientGameRuntimeEntry>> = {
	'kerb-racing': {
		slug: 'kerb-racing',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/kerb-racing/ui/KerbRacingApp.svelte')
	},
	'ping-pong': {
		slug: 'ping-pong',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/ping-pong/ui/PongGame.svelte')
	},
	'neon-dash': {
		slug: 'neon-dash',
		kind: 'svelte',
		loadComponent: () => import('#lib/games/neon-dash/ui/NeonDash.svelte')
	}
};

export function getClientGameRuntime(slug: string): ClientGameRuntimeEntry | null {
	return CLIENT_RUNTIME_REGISTRY[slug] ?? null;
}

export function listClientRegisteredSlugs(): string[] {
	return Object.keys(CLIENT_RUNTIME_REGISTRY);
}

