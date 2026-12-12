import { getGameBySlug, isGameAvailableInCatalog } from '#lib/platform/game-catalog.js';
import {
	getServerConfig,
	isMongoConfigured,
	type ServerAuthConfig
} from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import type { GameFlagDoc } from '#lib/server/repositories/types.js';

const FLAGS_CACHE_SYM = Symbol.for('side_quest_game_flags_cache');
const FLAGS_CACHE_TTL_MS = 15_000;
const DEFAULT_MAINTENANCE_REASON = 'This title is temporarily unavailable for maintenance.';

interface CachedFlagsEntry {
	readonly fetchedAtMs: number;
	readonly disabledReasons: ReadonlyMap<string, string>;
}

export interface GameAvailabilityResult {
	readonly enabled: boolean;
	readonly reason: string;
	readonly source: 'env' | 'db' | 'catalog' | 'none';
}

export type ResolvedGamePluginResult =
	| { readonly ok: true; readonly plugin: GameServerPlugin }
	| { readonly ok: false; readonly status: 404 | 503; readonly error: string };

export function resetGameFlagsCache(): void {
	const g = globalThis as Record<symbol, CachedFlagsEntry | undefined>;
	delete g[FLAGS_CACHE_SYM];
}

async function defaultLoadDisabledDbFlags(): Promise<readonly GameFlagDoc[]> {
	const cols = await getMongoCollections();
	if (!cols) return [];
	return cols.gameFlags.find({ enabled: false }).toArray();
}

async function loadCachedDisabledMap(
	config: ServerAuthConfig,
	loadDbFlags: () => Promise<readonly GameFlagDoc[]>
): Promise<ReadonlyMap<string, string>> {
	if (!isMongoConfigured(config)) {
		return new Map<string, string>();
	}

	const g = globalThis as Record<symbol, CachedFlagsEntry | undefined>;
	const cached = g[FLAGS_CACHE_SYM];
	const nowMs = Date.now();
	if (cached && nowMs - cached.fetchedAtMs < FLAGS_CACHE_TTL_MS) {
		return cached.disabledReasons;
	}

	try {
		const docs = await loadDbFlags();
		const map = new Map<string, string>();
		for (const doc of docs) {
			if (!doc.enabled) {
				map.set(doc.slug.trim().toLowerCase(), doc.reason?.trim() || DEFAULT_MAINTENANCE_REASON);
			}
		}
		g[FLAGS_CACHE_SYM] = { fetchedAtMs: nowMs, disabledReasons: map };
		return map;
	} catch {
		return cached?.disabledReasons ?? new Map<string, string>();
	}
}

/**
 * Checks whether a registered game is enabled or paused via `DISABLED_GAMES` env or cached DB `game_flags`.
 */
export async function checkGameAvailability(
	slug: string,
	options: {
		readonly config?: ServerAuthConfig;
		readonly loadDbFlags?: () => Promise<readonly GameFlagDoc[]>;
	} = {}
): Promise<GameAvailabilityResult> {
	const normalizedSlug = slug.trim().toLowerCase();
	const manifest = getGameBySlug(normalizedSlug);
	if (manifest && !isGameAvailableInCatalog(manifest)) {
		return {
			enabled: false,
			reason:
				manifest.status === 'coming-soon'
					? 'This title is coming soon and is not yet playable.'
					: DEFAULT_MAINTENANCE_REASON,
			source: 'catalog'
		};
	}

	const config = options.config ?? getServerConfig();
	if ((config.disabledGames ?? []).includes(normalizedSlug)) {
		return {
			enabled: false,
			reason: DEFAULT_MAINTENANCE_REASON,
			source: 'env'
		};
	}

	const dbDisabled = await loadCachedDisabledMap(
		config,
		options.loadDbFlags ?? defaultLoadDisabledDbFlags
	);
	const dbReason = dbDisabled.get(normalizedSlug);
	if (dbReason !== undefined) {
		return {
			enabled: false,
			reason: dbReason,
			source: 'db'
		};
	}

	return { enabled: true, reason: '', source: 'none' };
}

/**
 * Resolves a game's server plugin while enforcing the runtime kill-switch (`404` unknown, `503` disabled).
 */
export async function resolveAvailableGamePlugin(
	slug: string,
	options: {
		readonly config?: ServerAuthConfig;
		readonly loadDbFlags?: () => Promise<readonly GameFlagDoc[]>;
	} = {}
): Promise<ResolvedGamePluginResult> {
	const normalizedSlug = slug.trim().toLowerCase();
	const manifest = getGameBySlug(normalizedSlug);
	if (manifest && !isGameAvailableInCatalog(manifest)) {
		return { ok: false, status: 404, error: 'Game is not available yet.' };
	}

	const plugin = await getGameServerPlugin(normalizedSlug);
	if (!plugin) {
		return { ok: false, status: 404, error: 'Unknown game slug.' };
	}

	const availability = await checkGameAvailability(slug, options);
	if (!availability.enabled) {
		return { ok: false, status: 503, error: availability.reason };
	}

	return { ok: true, plugin };
}
