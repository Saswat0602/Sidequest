import { pingPongPlugin } from './ping-pong-plugin.js';
import { kerbRacingServerPlugin } from '#lib/server/games/kerb-racing-plugin.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';

import { neonDashPlugin } from './neon-dash-plugin.js';

const REGISTERED_PLUGINS: Readonly<Record<string, GameServerPlugin>> = {
	'ping-pong': pingPongPlugin,
	'neon-dash': neonDashPlugin,
	'kerb-racing': kerbRacingServerPlugin
};

export function getGameServerPlugin(slug: string): GameServerPlugin | null {
	return Object.prototype.hasOwnProperty.call(REGISTERED_PLUGINS, slug)
		? REGISTERED_PLUGINS[slug]
		: null;
}

export function listRegisteredGameSlugs(): readonly string[] {
	return Object.keys(REGISTERED_PLUGINS);
}
