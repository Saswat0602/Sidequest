import type { GameSaveDescriptor, UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export const PONG_SAVE_SCHEMA_VERSION = 1;
export const MAX_RECENT_WIN_IDS = 64;

export type Mode = 'solo' | 'duo';
export type PlayType = Mode | 'cup';
export type Difficulty = 'rookie' | 'pro' | 'overlord';
export type Rules = 'classic' | 'overdrive';
export type TableTheme = 'wood' | 'slate' | 'clay' | 'glass';
export type CupTier = 0 | 1 | 2;

export const TABLE_THEME_ORDER: readonly TableTheme[] = ['wood', 'slate', 'clay', 'glass'];
export const DEFAULT_TABLE_THEME: TableTheme = 'slate';
export const CUP_TIERS: readonly Difficulty[] = ['rookie', 'pro', 'overlord'];
export const TARGET_SCORES = [5, 7, 11] as const;
export const RULE_OPTIONS: readonly Rules[] = ['classic', 'overdrive'];
export const PLAY_TYPE_VALUES: readonly PlayType[] = ['solo', 'duo', 'cup'];
export const PLAY_TYPE_LABELS: Record<PlayType, string> = {
	solo: 'Solo vs AI',
	duo: 'Local versus',
	cup: 'Arcade Cup'
};
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
	rookie: 'Rookie',
	pro: 'Pro',
	overlord: 'Overlord'
};
export const TABLE_THEME_LABELS: Record<TableTheme, string> = {
	wood: 'Wood',
	slate: 'Slate',
	clay: 'Clay',
	glass: 'Glass'
};
export const RULE_LABELS: Record<Rules, string> = {
	classic: 'Classic',
	overdrive: 'Overdrive'
};

export type Settings = {
	mode: Mode;
	ai: Difficulty;
	rules: Rules;
	target: number;
	theme: TableTheme;
	muted: boolean;
};

export type PongSave = Settings & {
	schemaVersion: number;
	bestRally: number;
	soloWins: number;
	recentWinIds: string[];
	cupTier: CupTier;
	cupCompleted: boolean;
	cupWins: number;
};

export const defaults: Settings = {
	mode: 'solo',
	ai: 'pro',
	rules: 'overdrive',
	target: 7,
	theme: DEFAULT_TABLE_THEME,
	muted: false
};

function parseTableTheme(raw: unknown): TableTheme {
	return raw === 'wood' || raw === 'slate' || raw === 'clay' || raw === 'glass'
		? raw
		: DEFAULT_TABLE_THEME;
}

function parseCupTier(raw: unknown): CupTier {
	return raw === 0 || raw === 1 || raw === 2 ? raw : 0;
}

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
		theme: parseTableTheme(data.theme),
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
	const cupTier = parseCupTier(data.cupTier);
	const cupCompleted = data.cupCompleted === true;
	const cupWins =
		typeof data.cupWins === 'number' && Number.isSafeInteger(data.cupWins) && data.cupWins >= 0
			? data.cupWins
			: 0;

	return {
		schemaVersion: PONG_SAVE_SCHEMA_VERSION,
		...settings,
		bestRally,
		soloWins,
		recentWinIds,
		cupTier,
		cupCompleted,
		cupWins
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

/** Records an Arcade Cup tier match outcome without touching soloWins or recentWinIds. */
export function recordCupOutcome(
	save: PongSave,
	won: boolean,
	tier: CupTier,
	bestRally: number
): PongSave {
	const nextBest = Math.max(save.bestRally, bestRally);
	if (!won) {
		return nextBest === save.bestRally ? save : { ...save, bestRally: nextBest };
	}
	if (tier < 2) {
		return {
			...save,
			bestRally: nextBest,
			cupTier: (tier + 1) as CupTier,
			cupCompleted: false
		};
	}
	return {
		...save,
		bestRally: nextBest,
		cupTier: 2,
		cupCompleted: true,
		cupWins: save.cupWins + 1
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
	const cupWins = Math.max(incoming.cupWins, existing.cupWins);
	let cupTier = incoming.cupTier;
	let cupCompleted = incoming.cupCompleted;
	if (incoming.cupWins < existing.cupWins) {
		cupTier = existing.cupTier;
		cupCompleted = existing.cupCompleted;
	} else if (
		incoming.cupWins === existing.cupWins &&
		!incoming.cupCompleted &&
		!existing.cupCompleted
	) {
		cupTier = Math.max(incoming.cupTier, existing.cupTier) as CupTier;
	}
	return {
		...incoming,
		schemaVersion: PONG_SAVE_SCHEMA_VERSION,
		bestRally: Math.max(incoming.bestRally, existing.bestRally),
		soloWins,
		recentWinIds,
		cupTier,
		cupCompleted,
		cupWins
	};
}

export interface SetupOptionButton {
	readonly id: string;
	readonly label: string;
	readonly active: boolean;
	readonly pick: () => void;
}

export interface SetupFieldset {
	readonly label: string;
	readonly options: readonly SetupOptionButton[];
}

export function generateMatchId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
		n.toString(16).padStart(2, '0')
	).join('');
}

export function buildSetupFieldsets(
	save: PongSave,
	playType: PlayType,
	onPlayType: (next: PlayType) => void,
	onSet: <K extends keyof PongSave>(key: K, value: PongSave[K]) => void
): readonly SetupFieldset[] {
	const groups: SetupFieldset[] = [
		{
			label: 'Players',
			options: PLAY_TYPE_VALUES.map((value) => ({
				id: value,
				label: PLAY_TYPE_LABELS[value],
				active: playType === value,
				pick: () => onPlayType(value)
			}))
		}
	];
	if (playType === 'solo') {
		groups.push({
			label: 'Opponent',
			options: CUP_TIERS.map((tier) => ({
				id: tier,
				label: DIFFICULTY_LABELS[tier],
				active: save.ai === tier,
				pick: () => onSet('ai', tier)
			}))
		});
	}
	groups.push(
		{
			label: 'Table',
			options: TABLE_THEME_ORDER.map((theme) => ({
				id: theme,
				label: TABLE_THEME_LABELS[theme],
				active: save.theme === theme,
				pick: () => onSet('theme', theme)
			}))
		},
		{
			label: 'Rules',
			options: RULE_OPTIONS.map((rule) => ({
				id: rule,
				label: RULE_LABELS[rule],
				active: save.rules === rule,
				pick: () => onSet('rules', rule)
			}))
		},
		{
			label: 'First to',
			options: TARGET_SCORES.map((target) => ({
				id: String(target),
				label: String(target),
				active: save.target === target,
				pick: () => onSet('target', target)
			}))
		}
	);
	return groups;
}

export function resolveMatchSettings(
	save: PongSave,
	playType: PlayType,
	cupTier: CupTier
): Settings {
	return playType === 'cup'
		? { ...save, mode: 'solo', ai: CUP_TIERS[cupTier] }
		: { ...save, mode: playType };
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
