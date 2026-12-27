import type { GameServerPlugin } from '#lib/server/games/types.js';

const PLUGIN_LOADERS: Readonly<Record<string, () => Promise<GameServerPlugin>>> = {
	'ping-pong': async () => (await import('./ping-pong-plugin.js')).pingPongPlugin,
	'neon-dash': async () => (await import('./neon-dash-plugin.js')).neonDashPlugin,
	'kerb-racing': async () =>
		(await import('#lib/server/games/kerb-racing-plugin.js')).kerbRacingServerPlugin,
	skyhook: async () => (await import('./skyhook-plugin.js')).skyhookServerPlugin,
	pacman: async () => (await import('./pacman-plugin.js')).pacmanServerPlugin,
	shooter: async () => (await import('./shooter-plugin.js')).shooterServerPlugin,
	'nebula-dash': async () => (await import('./nebula-dash-plugin.js')).nebulaDashServerPlugin,
	'space-waves': async () => (await import('./space-waves-plugin.js')).spaceWavesServerPlugin,
	'stack-tower': async () => (await import('./stack-tower-plugin.js')).stackTowerServerPlugin,
	'ricochet-breaker': async () =>
		(await import('./ricochet-breaker-plugin.js')).ricochetBreakerServerPlugin,
	'flip-slice': async () => (await import('./flip-slice-plugin.js')).flipSliceServerPlugin,
	'torque-trials': async () => (await import('./torque-trials-plugin.js')).torqueTrialsServerPlugin,
	'midnight-apex': async () => (await import('./midnight-apex-plugin.js')).midnightApexServerPlugin
};

const pluginCache = new Map<string, Promise<GameServerPlugin | null>>();

export function isRegisteredGameSlug(slug: string): boolean {
	return Object.prototype.hasOwnProperty.call(PLUGIN_LOADERS, slug.trim().toLowerCase());
}

export function listRegisteredGameSlugs(): readonly string[] {
	return Object.keys(PLUGIN_LOADERS);
}

export async function getGameServerPlugin(slug: string): Promise<GameServerPlugin | null> {
	const normalized = slug.trim().toLowerCase();
	const loader = Object.prototype.hasOwnProperty.call(PLUGIN_LOADERS, normalized)
		? PLUGIN_LOADERS[normalized]
		: undefined;
	if (!loader) return null;

	const cached = pluginCache.get(normalized);
	if (cached) return cached;

	const pending = loader().catch(() => {
		pluginCache.delete(normalized);
		return null;
	});
	pluginCache.set(normalized, pending);
	return pending;
}
