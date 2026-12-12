import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const PONG_SAVE_SCHEMA_VERSION = 1;
export const MAX_RECENT_WIN_IDS = 64;

export type Mode = 'solo' | 'duo';
export type Difficulty = 'rookie' | 'pro' | 'overlord';
export type Rules = 'classic' | 'overdrive';

export type Settings = {
	mode: Mode;
	ai: Difficulty;
	rules: Rules;
	target: number;
	muted: boolean;
};

export type PongSave = Settings & {
	schemaVersion: number;
	bestRally: number;
	soloWins: number;
	recentWinIds: string[];
};

export const defaults: Settings = {
	mode: 'solo',
	ai: 'pro',
	rules: 'overdrive',
	target: 7,
	muted: false
};

function sanitizeWinIds(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	const out: string[] = [];
	const seen = new Set<string>();
	for (const entry of raw) {
		if (typeof entry !== 'string' || !/^[a-f0-9]{32}$/i.test(entry) || seen.has(entry)) {
			continue;
		}
		seen.add(entry);
		out.push(entry);
	}
	return out;
}

/**
 * Parses and migrates Ping Pong progression saves (`v0` unversioned `winIds` array ->
 * `v1` bounded `recentWinIds` ring buffer + cumulative `soloWins` counter).
 */
export function parseSave(raw: unknown): PongSave {
	const data = isPlainRecord(raw) ? raw : {};
	const settings: Settings = {
		mode: data.mode === 'duo' ? 'duo' : 'solo',
		ai: data.ai === 'rookie' || data.ai === 'overlord' ? data.ai : 'pro',
		rules: data.rules === 'classic' ? 'classic' : 'overdrive',
		target: data.target === 5 || data.target === 11 ? data.target : 7,
		muted: data.muted === true
	};
	const bestRally =
		typeof data.bestRally === 'number' && Number.isSafeInteger(data.bestRally)
			? Math.max(0, data.bestRally)
			: 0;

	const legacyIds = sanitizeWinIds(data.winIds);
	const v1Ids = sanitizeWinIds(data.recentWinIds);
	const mergedUniqueIds = sanitizeWinIds([...legacyIds, ...v1Ids]);
	const recentWinIds = mergedUniqueIds.slice(-MAX_RECENT_WIN_IDS);

	const explicitSoloWins =
		typeof data.soloWins === 'number' && Number.isSafeInteger(data.soloWins) && data.soloWins >= 0
			? data.soloWins
			: 0;
	const soloWins = Math.max(explicitSoloWins, mergedUniqueIds.length);

	return {
		schemaVersion: PONG_SAVE_SCHEMA_VERSION,
		...settings,
		bestRally,
		soloWins,
		recentWinIds
	};
}

/** Records a new solo match victory into the bounded ring buffer + total counter cleanly. */
export function recordSoloWin(save: PongSave, matchId: string, bestRally: number): PongSave {
	const nextBestRally = Math.max(save.bestRally, bestRally);
	const validId = /^[a-f0-9]{32}$/i.test(matchId);
	if (!validId || save.recentWinIds.includes(matchId)) {
		return {
			...save,
			schemaVersion: PONG_SAVE_SCHEMA_VERSION,
			bestRally: nextBestRally
		};
	}
	const recentWinIds = [...save.recentWinIds, matchId].slice(-MAX_RECENT_WIN_IDS);
	return {
		...save,
		schemaVersion: PONG_SAVE_SCHEMA_VERSION,
		bestRally: nextBestRally,
		soloWins: Math.max(save.soloWins + 1, recentWinIds.length),
		recentWinIds
	};
}

export function mergeSave(incoming: PongSave, existing: PongSave): PongSave {
	const existingSet = new Set(existing.recentWinIds);
	const novelIncomingIds = incoming.recentWinIds.filter((id) => !existingSet.has(id));
	const recentWinIds = [...existing.recentWinIds, ...novelIncomingIds].slice(-MAX_RECENT_WIN_IDS);
	const soloWins = Math.max(
		existing.soloWins + novelIncomingIds.length,
		incoming.soloWins,
		recentWinIds.length
	);
	return {
		...incoming,
		schemaVersion: PONG_SAVE_SCHEMA_VERSION,
		bestRally: Math.max(incoming.bestRally, existing.bestRally),
		soloWins,
		recentWinIds
	};
}

export function summarize(s: PongSave): string {
	return `${s.soloWins} solo wins · Best rally ${s.bestRally}`;
}

export const pongSaveDescriptor: GameSaveDescriptor<PongSave> = {
	slug: 'ping-pong',
	schemaVersion: PONG_SAVE_SCHEMA_VERSION,
	createDefault: () => parseSave(null),
	parse: parseSave,
	merge: mergeSave,
	summarize,
	extractMetrics: (s) => extractPongMetrics(s)
};

export function extractPongMetrics(
	s: PongSave,
	lastPlayed: string | null = null
): UnifiedGameMetrics {
	const stars = s.soloWins >= 5 ? 3 : s.soloWins >= 2 ? 2 : s.soloWins >= 1 ? 1 : 0;
	return {
		bestScore: s.bestRally > 0 ? `${s.bestRally} rally` : null,
		stars,
		unlockedLevel: 1,
		plays: s.soloWins,
		lastPlayed
	};
}
