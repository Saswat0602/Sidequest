import { describe, expect, it } from 'vitest';
import { getPlayableCatalog } from '#lib/platform/game-catalog.js';
import {
	aggregatePlayerStats,
	filterAndSortGames,
	formatInputModeChips,
	formatRunCount,
	formatUtcCountdown,
	getDailyQuestForDate,
	getSpotlightGames
} from '#lib/platform/hub/hub-model.js';

describe('Hub model helpers', () => {
	const games = getPlayableCatalog();

	it('pluralizes run counts accurately', () => {
		expect(formatRunCount(0)).toBe('0 runs');
		expect(formatRunCount(1)).toBe('1 run');
		expect(formatRunCount(2)).toBe('2 runs');
		expect(formatRunCount(-3)).toBe('0 runs');
		expect(formatRunCount(4.9)).toBe('4 runs');
	});

	it('formats UTC countdown and selects deterministic daily quest per date', () => {
		expect(formatUtcCountdown(0)).toBe('00:00:00');
		expect(formatUtcCountdown(-5000)).toBe('00:00:00');
		expect(formatUtcCountdown((8 * 3600 + 42 * 60 + 19) * 1000)).toBe('08:42:19');

		const d1 = new Date('2026-12-27T09:00:00Z');
		const d2 = new Date('2026-12-27T23:55:00Z');
		const q1 = getDailyQuestForDate(games, d1);
		const q2 = getDailyQuestForDate(games, d2);
		expect(q1).not.toBeNull();
		expect(q1?.dateKey).toBe('2026-12-27');
		expect(q1?.game.slug).toBe(q2?.game.slug);
		expect(q1?.resetsAtMs).toBe(Date.UTC(2026, 11, 28, 0, 0, 0, 0));
	});

	it('selects spotlight games and computes compact input mode chips', () => {
		const spotlight = getSpotlightGames(games);
		expect(spotlight).toHaveLength(3);
		expect(spotlight.map((g) => g.slug)).toEqual(['kerb-racing', 'nebula-dash', 'skyhook']);

		const pingPong = games.find((g) => g.slug === 'ping-pong');
		const kerb = games.find((g) => g.slug === 'kerb-racing');
		expect(pingPong ? formatInputModeChips(pingPong) : []).toEqual(['2p', 'touch']);
		expect(kerb ? formatInputModeChips(kerb) : []).toEqual(['touch', 'gamepad']);
	});

	it('aggregates real player stats and filters/sorts library cleanly', () => {
		const localMetrics = {
			'kerb-racing': {
				bestScore: '01:02.300',
				stars: 2,
				unlockedLevel: 2,
				plays: 1,
				lastPlayed: '2026-12-27T08:00:00.000Z'
			},
			skyhook: {
				bestScore: '7.77s',
				stars: 2,
				unlockedLevel: 2,
				plays: 4,
				lastPlayed: '2026-12-27T10:00:00.000Z'
			}
		};

		const stats = aggregatePlayerStats(games, localMetrics, {});
		expect(stats.totalRuns).toBe(5);
		expect(stats.gamesPlayed).toBe(2);
		expect(stats.totalGames).toBe(games.length);
		expect(stats.totalStars).toBe(4);
		expect(stats.mostRecentGame?.slug).toBe('skyhook');

		const twoPlayerMatches = filterAndSortGames(games, {
			category: 'All',
			query: '2-player',
			sortBy: 'featured',
			localMetrics,
			cloudSummaries: {}
		});
		expect(twoPlayerMatches.map((g) => g.slug)).toContain('ping-pong');

		const mostPlayed = filterAndSortGames(games, {
			category: 'All',
			query: '',
			sortBy: 'most-played',
			localMetrics,
			cloudSummaries: {}
		});
		expect(mostPlayed[0]?.slug).toBe('skyhook');
		expect(mostPlayed[1]?.slug).toBe('kerb-racing');

		const alpha = filterAndSortGames(games, {
			category: 'All',
			query: '',
			sortBy: 'alphabetical',
			localMetrics,
			cloudSummaries: {}
		});
		expect(alpha[0]?.title.localeCompare(alpha[1]?.title ?? '')).toBeLessThanOrEqual(0);
	});
});
