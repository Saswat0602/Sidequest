import { getGameBySlug, isGameAvailableInCatalog } from '#lib/platform/game-catalog.js';
import {
	getServerConfig,
	isMongoConfigured,
	type ServerAuthConfig
} from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import { getGameServerPlugin, isRegisteredGameSlug } from '#lib/server/games/registry.js';
import type { GameServerPlugin } from '#lib/server/games/types.js';
import type { GameFlagDoc } from '#lib/server/repositories/types.js';

const FLAGS_CACHE_TTL_MS = 15_000;
const MAX_AGE_MS = 120_000;
const RETRY_MS = 5000;
const WAIT_MS = 500;
const DEFAULT_MAINTENANCE_REASON = 'This title is temporarily unavailable for maintenance.';

type FlagMap = ReadonlyMap<string, string>;
interface CachedFlagsEntry {
	flags?: FlagMap;
	expires: number;
	refreshAt: number;
	pending?: Promise<void>;
}

interface AvailabilityOptions {
	readonly config?: ServerAuthConfig;
	readonly loadDbFlags?: () => Promise<readonly GameFlagDoc[]>;
	readonly requireDecision?: boolean;
}

const cache = new Map<string, CachedFlagsEntry>();
const empty: FlagMap = new Map();

export interface GameAvailabilityResult {
	readonly enabled: boolean;
	readonly reason: string;
	readonly source: 'env' | 'db' | 'catalog' | 'none';
}

export type ResolvedGamePluginResult =
	| { readonly ok: true; readonly plugin: GameServerPlugin }
	| { readonly ok: false; readonly status: 404 | 503; readonly error: string };

export function resetGameFlagsCache(): void {
	cache.clear();
}

async function defaultLoadDisabledDbFlags(): Promise<readonly GameFlagDoc[]> {
	const cols = await getMongoCollections();
	if (!cols) throw new Error('Flag store unavailable');
	return cols.gameFlags
		.find({ enabled: false }, { maxTimeMS: 1500, projection: { slug: 1, reason: 1, enabled: 1 } })
		.toArray();
}

async function refresh(entry: CachedFlagsEntry, load: () => Promise<readonly GameFlagDoc[]>) {
	try {
		const docs = await load();
		const flags = new Map<string, string>();
		for (const doc of docs) {
			if (!doc.enabled)
				flags.set(doc.slug.trim().toLowerCase(), doc.reason?.trim() || DEFAULT_MAINTENANCE_REASON);
		}
		entry.flags = flags;
		entry.expires = Date.now() + MAX_AGE_MS;
		entry.refreshAt = Date.now() + FLAGS_CACHE_TTL_MS;
	} catch {
		entry.refreshAt = Date.now() + RETRY_MS;
	}
}

async function loadCachedDisabledMap(
	config: ServerAuthConfig,
	load: () => Promise<readonly GameFlagDoc[]>
): Promise<FlagMap | undefined> {
	if (!isMongoConfigured(config)) return empty;
	const key = JSON.stringify([config.mongoUri, config.mongoDbName]);
	const entry: CachedFlagsEntry = cache.get(key) ?? { expires: 0, refreshAt: 0 };
	cache.set(key, entry);
	if (Date.now() >= entry.refreshAt) {
		if (!entry.pending) {
			// One shared wait deadline. Keep the underlying lookup in flight after a timeout.
			const lookup = refresh(entry, load).finally(() => {
				entry.pending = undefined;
			});
			let timer: ReturnType<typeof setTimeout>;
			const deadline = new Promise<void>((resolve) => {
				timer = setTimeout(resolve, WAIT_MS);
			});
			entry.pending = Promise.race([lookup, deadline]).finally(() => clearTimeout(timer));
		}
		await entry.pending;
	}
	return Date.now() < entry.expires ? entry.flags : undefined;
}

/**
 * Checks whether a registered game is enabled or paused via `DISABLED_GAMES` env or cached DB `game_flags`.
 */
export async function checkGameAvailability(
	slug: string,
	options: AvailabilityOptions = {}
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
	if (!dbDisabled && options.requireDecision) {
		return {
			enabled: false,
			reason: 'Game availability is temporarily unavailable.',
			source: 'db'
		};
	}
	const dbReason = dbDisabled?.get(normalizedSlug);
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
 * Checks static registration and the runtime kill-switch before importing a plugin (`404` unknown, `503` disabled).
 */
export async function checkGameApiAvailability(
	slug: string,
	options: AvailabilityOptions = {}
): Promise<{ ok: true } | Extract<ResolvedGamePluginResult, { ok: false }>> {
	const normalizedSlug = slug.trim().toLowerCase();
	const manifest = getGameBySlug(normalizedSlug);
	if (manifest && !isGameAvailableInCatalog(manifest)) {
		return { ok: false, status: 404, error: 'Game is not available yet.' };
	}

	if (!isRegisteredGameSlug(normalizedSlug)) {
		return { ok: false, status: 404, error: 'Unknown game slug.' };
	}

	const availability = await checkGameAvailability(slug, { ...options, requireDecision: true });
	if (!availability.enabled) {
		return { ok: false, status: 503, error: availability.reason };
	}

	return { ok: true };
}

export async function resolveAvailableGamePlugin(
	slug: string,
	options: AvailabilityOptions = {}
): Promise<ResolvedGamePluginResult> {
	const decision = await checkGameApiAvailability(slug, options);
	if (!decision.ok) return decision;
	const plugin = await getGameServerPlugin(slug);
	return plugin ? { ok: true, plugin } : { ok: false, status: 404, error: 'Unknown game slug.' };
}
