import { describe, expect, it } from 'vitest';
import { PacmanSimulation } from '#lib/games/pacman/game/engine.js';
import {
	CELL_DOT,
	CELL_POWER,
	createMazeGrid,
	getMazeTemplate,
	isWalkableForPac,
	PACMAN_COLS,
	PACMAN_ROWS
} from '#lib/games/pacman/game/maze.js';
import {
	PACMAN_THEME_IDS,
	PACMAN_THEME_PALETTES,
	type PacmanMazeId
} from '#lib/games/pacman/game/maze-variants.js';
import {
	createDefaultPacmanSave,
	createPacmanScoreSubmission,
	mergePacmanSave,
	parsePacmanSave,
	recordPacmanRun
} from '#lib/games/pacman/progression/save.js';
import { FIXED_DT } from '#lib/platform/loop.js';

function reachableDotCount(mazeId: PacmanMazeId): {
	totalDots: number;
	powerPellets: number;
	reachedDots: number;
} {
	const { grid, totalDots, powerPellets } = createMazeGrid(undefined, mazeId);
	const visited = new Uint8Array(PACMAN_COLS * PACMAN_ROWS);
	const queue: [number, number][] = [[13, 23]];
	visited[23 * PACMAN_COLS + 13] = 1;
	let reachedDots = 0;

	while (queue.length > 0) {
		const [c, r] = queue.shift()!;
		const code = grid[r * PACMAN_COLS + c];
		if (code === CELL_DOT || code === CELL_POWER) reachedDots += 1;
		for (const [dc, dr] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		] as const) {
			let nc = c + dc;
			const nr = r + dr;
			if (nr === 14 && nc < 0) nc = PACMAN_COLS - 1;
			else if (nr === 14 && nc >= PACMAN_COLS) nc = 0;
			if (nc < 0 || nc >= PACMAN_COLS || nr < 0 || nr >= PACMAN_ROWS) continue;
			const idx = nr * PACMAN_COLS + nc;
			if (visited[idx] || !isWalkableForPac(grid, nc, nr)) continue;
			visited[idx] = 1;
			queue.push([nc, nr]);
		}
	}
	return { totalDots, powerPellets, reachedDots };
}

describe('Pac-Man optional maze variants, palettes & Classic isolation', () => {
	it.each(['classic', 'remix', 'speed'] as const)(
		'validates %s 28x31 geometry, 4 power pellets, and 100% BFS pellet reachability',
		(mazeId) => {
			const template = getMazeTemplate(mazeId);
			expect(template.length).toBe(PACMAN_ROWS);
			for (const row of template) {
				expect(row.length).toBe(PACMAN_COLS);
			}
			const check = reachableDotCount(mazeId);
			expect(check.powerPellets).toBe(4);
			expect(check.totalDots).toBeGreaterThan(180);
			expect(check.reachedDots).toBe(check.totalDots);
		}
	);

	it('defines all 3 restrained non-neon maze palettes and wraps tunnels identically on alternate mazes', () => {
		expect(PACMAN_THEME_IDS).toEqual(['carbon', 'blueprint', 'amber']);
		for (const id of PACMAN_THEME_IDS) {
			expect(PACMAN_THEME_PALETTES[id].calloutBg).toBeTruthy();
			expect(PACMAN_THEME_PALETTES[id].ghostCalloutInk).toBeTruthy();
		}

		for (const mazeId of ['remix', 'speed'] as const) {
			const sim = new PacmanSimulation(1980);
			sim.startNewGame(1980, mazeId);
			sim.phase = 'PLAYING';
			sim.pac.x = 0.05;
			sim.pac.y = 14.5;
			sim.pac.dir = 'LEFT';
			sim.pac.nextDir = 'LEFT';
			sim.pac.pauseFrames = 0;
			for (let i = 0; i < 10; i += 1) sim.step(FIXED_DT);
			expect(sim.pac.x).toBeGreaterThan(25);
		}
	});

	it('isolates alternate maze high scores and leaderboard submissions from Classic 1980', () => {
		const base = createDefaultPacmanSave();
		const afterRemix = recordPacmanRun(base, {
			score: 18_000,
			level: 3,
			dotsEaten: 300,
			ghostsEaten: 4,
			mazeId: 'remix'
		});
		expect(afterRemix.highScore).toBe(0);
		expect(afterRemix.bestLevel).toBe(1);
		expect(afterRemix.altHighScores?.remix).toBe(18_000);
		expect(afterRemix.gamesPlayed).toBe(1);

		const merged = mergePacmanSave(
			parsePacmanSave({ mazeId: 'speed', themeId: 'amber' }),
			afterRemix
		);
		expect(merged.highScore).toBe(0);
		expect(merged.altHighScores?.remix).toBe(18_000);
		expect(merged.mazeId).toBe('speed');
		expect(merged.themeId).toBe('amber');

		expect(() =>
			createPacmanScoreSubmission({
				score: 5_000,
				level: 1,
				dotsEaten: 200,
				ghostsEaten: 1,
				fruitsEaten: 0,
				mazeId: 'remix'
			})
		).toThrow();
	});
});
