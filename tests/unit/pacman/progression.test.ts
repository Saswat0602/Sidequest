import { describe, expect, it } from 'vitest';
import {
	computeMaxScoreThroughLevel,
	computeMinPacmanRunMs,
	evaluatePacmanMedal
} from '#lib/games/pacman/game/rules.js';
import {
	createPacmanScoreSubmission,
	extractPacmanMetrics,
	pacmanSaveDescriptor,
	recordPacmanRun
} from '#lib/games/pacman/progression/save.js';
import { pacmanServerPlugin } from '#lib/server/games/pacman-plugin.js';

describe('Pac-Man Progression, Anti-Cheat Bounds & Server Plugin', () => {
	it('parses, records, merges, and extracts unified Hub metrics cleanly', () => {
		const initial = pacmanSaveDescriptor.createDefault();
		expect(initial.highScore).toBe(0);
		expect(extractPacmanMetrics(initial)).toEqual({
			bestScore: null,
			stars: 0,
			unlockedLevel: 1,
			plays: 0,
			lastPlayed: null
		});

		const afterRun = recordPacmanRun(initial, {
			score: 12_450,
			level: 2,
			dotsEaten: 260,
			ghostsEaten: 6
		});
		expect(afterRun.highScore).toBe(12_450);
		expect(afterRun.bestLevel).toBe(2);
		expect(afterRun.gamesPlayed).toBe(1);
		expect(extractPacmanMetrics(afterRun)).toEqual({
			bestScore: '12,450 pts',
			stars: 2,
			unlockedLevel: 2,
			plays: 1,
			lastPlayed: null
		});

		const merged = pacmanSaveDescriptor.merge(
			pacmanSaveDescriptor.parse({ highScore: 5_000, bestLevel: 3, showAiDebug: true }),
			afterRun
		);
		expect(merged.highScore).toBe(12_450);
		expect(merged.bestLevel).toBe(3);
		expect(merged.showAiDebug).toBe(true);
	});

	it('validates legitimate scores and rejects fabricated score / duration bounds', () => {
		expect(evaluatePacmanMedal(2_490)).toBe('none');
		expect(evaluatePacmanMedal(2_500)).toBe('bronze');
		expect(evaluatePacmanMedal(10_000)).toBe('silver');
		expect(evaluatePacmanMedal(25_000)).toBe('gold');

		const validSub = createPacmanScoreSubmission({
			score: 3_100,
			level: 1,
			dotsEaten: 244,
			ghostsEaten: 2,
			fruitsEaten: 1,
			runToken: 'tok-123'
		});
		const accepted = pacmanServerPlugin.validateScore(validSub);
		expect(accepted).not.toBeNull();
		expect(accepted?.boardKey).toBe('classic');
		expect(accepted?.direction).toBe('desc');
		expect(accepted?.meta.medal).toBe('bronze');

		const minMs = pacmanServerPlugin.getMinRunDurationMs?.(accepted!);
		expect(minMs).toBe(computeMinPacmanRunMs({ level: 1, dotsEaten: 244, ghostsEaten: 2 }));
		expect(minMs).toBeGreaterThan(25_000);

		// Reject score exceeding theoretical maximum for dots/ghosts/fruits eaten
		const impossible = pacmanServerPlugin.validateScore({
			boardKey: 'classic',
			value: 50_000,
			meta: { mode: 'classic', level: 1, dotsEaten: 10, ghostsEaten: 0, fruitsEaten: 0 }
		});
		expect(impossible).toBeNull();
		expect(computeMaxScoreThroughLevel(1, 10, 0, 0)).toBe(260);

		// Reject non-multiple-of-10 score
		expect(
			pacmanServerPlugin.validateScore({
				boardKey: 'classic',
				value: 1_234,
				meta: { mode: 'classic', level: 1, dotsEaten: 200, ghostsEaten: 0, fruitsEaten: 0 }
			})
		).toBeNull();
	});

	it('reconciles authoritative state against verified scores and computes Global Arcade ranking', () => {
		const reconciled = pacmanServerPlugin.reconcileState?.(
			{ highScore: 999_990, bestLevel: 99, gamesPlayed: 4, showAiDebug: true },
			{ highScore: 1_200, bestLevel: 1, gamesPlayed: 2 },
			[
				{
					userId: 'u1',
					handle: 'alice',
					gameSlug: 'pacman',
					boardKey: 'classic',
					direction: 'desc',
					value: 26_400,
					sortKey: -26_400,
					formattedValue: '26,400 pts',
					pointsEarned: 100,
					meta: { mode: 'classic', level: 3, medal: 'gold' },
					updatedAt: new Date()
				}
			]
		);
		expect(reconciled?.state.highScore).toBe(26_400);
		expect(reconciled?.state.bestLevel).toBe(3);
		expect(reconciled?.state.showAiDebug).toBe(true);

		const ranking = pacmanServerPlugin.computeRankingContribution([
			{
				userId: 'u1',
				handle: 'alice',
				gameSlug: 'pacman',
				boardKey: 'classic',
				direction: 'desc',
				value: 26_400,
				sortKey: -26_400,
				formattedValue: '26,400 pts',
				pointsEarned: 100,
				meta: { mode: 'classic', level: 3, medal: 'gold' },
				updatedAt: new Date()
			}
		]);
		expect(ranking).toEqual({
			arcadePoints: 100,
			goldMedals: 1,
			silverMedals: 0,
			bronzeMedals: 0
		});
	});
});
