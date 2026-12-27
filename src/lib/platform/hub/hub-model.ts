import type { GameCategory, GameManifest } from '#lib/platform/game-catalog.js';
import type { GameResumeSummaryItem } from '#lib/platform/leaderboard/types.js';
import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
import { createSeededRng, getDailySeedKey, getDailySeedNumber } from '#lib/platform/seed.js';

export type HubSortOption = 'featured' | 'most-played' | 'unplayed' | 'alphabetical';

export interface DailyQuestInfo {
	readonly dateKey: string;
	readonly game: GameManifest;
	readonly title: string;
	readonly description: string;
	readonly resetsAtMs: number;
}

export interface PlayerHubStats {
	readonly totalRuns: number;
	readonly gamesPlayed: number;
	readonly totalGames: number;
	readonly totalStars: number;
	readonly mostRecentGame: GameManifest | null;
	readonly mostRecentMetrics: UnifiedGameMetrics | null;
}

const DAILY_OBJECTIVES: readonly {
	readonly title: string;
	readonly description: string;
}[] = [
	{
		title: 'Daily Featured Run',
		description: 'Set a fresh run today and sharpen your personal best.'
	},
	{
		title: 'Star Chaser',
		description: 'Push for a higher rating and climb the board.'
	},
	{
		title: 'Precision Session',
		description: 'Complete a clean run and lock in a new mark.'
	}
];

export function formatRunCount(plays: number): string {
	const safe = Number.isFinite(plays) ? Math.max(0, Math.floor(plays)) : 0;
	return `${safe} ${safe === 1 ? 'run' : 'runs'}`;
}

export function getNextUtcMidnightMs(now: Date = new Date()): number {
	return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0);
}

export function formatUtcCountdown(msRemaining: number): string {
	const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getDailyQuestForDate(
	games: readonly GameManifest[],
	now: Date = new Date()
): DailyQuestInfo | null {
	if (games.length === 0) return null;
	const dateKey = getDailySeedKey(now);
	const rng = createSeededRng(getDailySeedNumber('daily-side-quest', now));
	const gameIndex = Math.floor(rng() * games.length) % games.length;
	const objectiveIndex = Math.floor(rng() * DAILY_OBJECTIVES.length) % DAILY_OBJECTIVES.length;
	const game = games[gameIndex];
	const objective = DAILY_OBJECTIVES[objectiveIndex];
	return {
		dateKey,
		game,
		title: objective.title,
		description: objective.description,
		resetsAtMs: getNextUtcMidnightMs(now)
	};
}

export function getSpotlightGames(games: readonly GameManifest[]): readonly GameManifest[] {
	const preferred = ['kerb-racing', 'nebula-dash', 'skyhook'] as const;
	const selected: GameManifest[] = [];
	for (const slug of preferred) {
		const found = games.find((g) => g.slug === slug);
		if (found) selected.push(found);
	}
	for (const game of games) {
		if (selected.length >= 3) break;
		if (!selected.some((s) => s.slug === game.slug)) selected.push(game);
	}
	return selected;
}

export function getShortGameLabel(title: string): string {
	const firstWord = title.split(/\s+/)[0] ?? title;
	return firstWord.length <= 10 ? firstWord : `${firstWord.slice(0, 9)}…`;
}

export function resolveGameMetrics(
	slug: string,
	localMetrics: Readonly<Record<string, UnifiedGameMetrics>>,
	cloudSummaries: Readonly<Record<string, GameResumeSummaryItem>>
): UnifiedGameMetrics | null {
	return cloudSummaries[slug]?.metrics ?? localMetrics[slug] ?? null;
}

export function aggregatePlayerStats(
	games: readonly GameManifest[],
	localMetrics: Readonly<Record<string, UnifiedGameMetrics>>,
	cloudSummaries: Readonly<Record<string, GameResumeSummaryItem>>
): PlayerHubStats {
	let totalRuns = 0;
	let gamesPlayed = 0;
	let totalStars = 0;
	let mostRecentGame: GameManifest | null = null;
	let mostRecentMetrics: UnifiedGameMetrics | null = null;
	let mostRecentMs = -1;

	for (const game of games) {
		const metrics = resolveGameMetrics(game.slug, localMetrics, cloudSummaries);
		if (!metrics) continue;
		const plays = Math.max(0, metrics.plays);
		const stars = Math.max(0, metrics.stars);
		const hasActivity = Boolean(metrics.bestScore || plays > 0 || stars > 0);
		totalRuns += plays;
		totalStars += stars;
		if (hasActivity) {
			gamesPlayed += 1;
			const tsSource = metrics.lastPlayed ?? cloudSummaries[game.slug]?.updatedAt ?? null;
			const ts = tsSource ? Date.parse(tsSource) : 0;
			const score = Number.isFinite(ts) && ts > 0 ? ts : plays > 0 ? 1 : 0;
			if (score > mostRecentMs || mostRecentGame === null) {
				mostRecentMs = score;
				mostRecentGame = game;
				mostRecentMetrics = metrics;
			}
		}
	}

	return {
		totalRuns,
		gamesPlayed,
		totalGames: games.length,
		totalStars,
		mostRecentGame,
		mostRecentMetrics
	};
}

export function matchesGameSearch(game: GameManifest, rawQuery: string): boolean {
	const query = rawQuery.trim().toLowerCase();
	if (!query) return true;
	const tokens = [
		game.title,
		game.slug,
		game.genre,
		game.tagline,
		...game.categories,
		game.inputSupport.touch ? 'touch mobile phone' : '',
		game.inputSupport.gamepad ? 'gamepad controller' : '',
		game.categories.includes('2-Player') ? '2p two player versus local' : ''
	];
	const haystack = tokens.join(' ').toLowerCase();
	return haystack.includes(query);
}

export function filterAndSortGames(
	games: readonly GameManifest[],
	options: {
		readonly category: 'All' | GameCategory;
		readonly query: string;
		readonly sortBy: HubSortOption;
		readonly localMetrics: Readonly<Record<string, UnifiedGameMetrics>>;
		readonly cloudSummaries: Readonly<Record<string, GameResumeSummaryItem>>;
	}
): readonly GameManifest[] {
	const filtered = games.filter((game) => {
		const categoryMatch = options.category === 'All' || game.categories.includes(options.category);
		return categoryMatch && matchesGameSearch(game, options.query);
	});

	if (options.sortBy === 'featured') return filtered;

	const sorted = [...filtered];
	if (options.sortBy === 'alphabetical') {
		sorted.sort((a, b) => a.title.localeCompare(b.title));
		return sorted;
	}

	const getPlays = (slug: string): number =>
		resolveGameMetrics(slug, options.localMetrics, options.cloudSummaries)?.plays ?? 0;

	if (options.sortBy === 'most-played') {
		sorted.sort((a, b) => getPlays(b.slug) - getPlays(a.slug));
	} else if (options.sortBy === 'unplayed') {
		sorted.sort((a, b) => getPlays(a.slug) - getPlays(b.slug));
	}
	return sorted;
}

export function formatInputModeChips(
	game: GameManifest
): readonly ('2p' | 'touch' | 'gamepad' | 'keys')[] {
	const chips: ('2p' | 'touch' | 'gamepad' | 'keys')[] = [];
	if (game.categories.includes('2-Player')) chips.push('2p');
	if (game.inputSupport.touch) chips.push('touch');
	if (game.inputSupport.gamepad) chips.push('gamepad');
	if (chips.length === 0) chips.push('keys');
	return chips.slice(0, 2);
}
