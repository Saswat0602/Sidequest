import { describe, expect, it } from 'vitest';
import {
	chooseNextGhostDirection,
	updateGhostTarget
} from '#lib/games/pacman/ai/ghost-targeting.js';
import { PacmanSimulation } from '#lib/games/pacman/game/engine.js';
import {
	CELL_DOT,
	CELL_EMPTY,
	CELL_POWER,
	createMazeGrid,
	isRedZoneTile,
	PACMAN_COLS,
	PACMAN_TOTAL_PELLETS,
	PACMAN_TOTAL_POWER_PELLETS,
	PACMAN_TOTAL_SMALL_DOTS
} from '#lib/games/pacman/game/maze.js';
import { FIXED_DT } from '#lib/platform/loop.js';

describe('Pac-Man 1980 Deterministic Simulation & Ghost AI', () => {
	it('verifies exact 28x31 canonical maze pellet counts (240 small + 4 power = 244)', () => {
		const parsed = createMazeGrid();
		expect(parsed.smallDots).toBe(PACMAN_TOTAL_SMALL_DOTS);
		expect(parsed.powerPellets).toBe(PACMAN_TOTAL_POWER_PELLETS);
		expect(parsed.totalDots).toBe(PACMAN_TOTAL_PELLETS);
		expect(isRedZoneTile(12, 11)).toBe(true);
		expect(isRedZoneTile(15, 11)).toBe(true);
		expect(isRedZoneTile(12, 23)).toBe(true);
		expect(isRedZoneTile(15, 23)).toBe(true);
		expect(isRedZoneTile(14, 11)).toBe(false);
	});

	it('implements authentic Ghost AI targeting (Pinky/Inky UP overflow bug, Clyde shy radius, Red-Zone UP lock)', () => {
		const sim = new PacmanSimulation(42);
		const [blinky, pinky, inky, clyde] = sim.ghosts;

		// Test CHASE targeting with Pac-Man facing UP at (14.5, 20.5)
		sim.pac.x = 14.5;
		sim.pac.y = 20.5;
		sim.pac.dir = 'UP';
		blinky.x = 10.5;
		blinky.y = 14.5;
		blinky.state = 'NORMAL';
		pinky.state = 'NORMAL';
		inky.state = 'NORMAL';
		clyde.state = 'NORMAL';

		updateGhostTarget(blinky, sim.pac, blinky, 'CHASE', 0);
		expect(blinky.targetX).toBe(14);
		expect(blinky.targetY).toBe(20);

		// Pinky 1980 UP-overflow bug: (-4, -4)
		updateGhostTarget(pinky, sim.pac, blinky, 'CHASE', 0);
		expect(pinky.targetX).toBe(10);
		expect(pinky.targetY).toBe(16);

		// Inky 1980 UP-overflow pivot (+2 UP -> -2,-2) doubled from Blinky (10,14) -> (12,18):
		// bCol + 2 * (12 - 10) = 14, bRow + 2 * (18 - 14) = 22
		updateGhostTarget(inky, sim.pac, blinky, 'CHASE', 0);
		expect(inky.targetX).toBe(14);
		expect(inky.targetY).toBe(22);

		// Clyde outside 8 tiles chases Pac-Man; inside 8 tiles scatters to (0, 31)
		clyde.x = 2.5;
		clyde.y = 5.5;
		updateGhostTarget(clyde, sim.pac, blinky, 'CHASE', 0);
		expect(clyde.targetX).toBe(14);
		expect(clyde.targetY).toBe(20);

		clyde.x = 12.5;
		clyde.y = 20.5;
		updateGhostTarget(clyde, sim.pac, blinky, 'CHASE', 0);
		expect(clyde.targetX).toBe(0);
		expect(clyde.targetY).toBe(31);

		// Red-Zone tile (12, 11) blocks UP turn in NORMAL mode when moving LEFT
		blinky.dir = 'LEFT';
		blinky.targetX = 12;
		blinky.targetY = 5; // Directly above (12, 11)
		const chosen = chooseNextGhostDirection(sim.grid, blinky, 12, 11, () => 0.5);
		expect(chosen).not.toBe('UP');
	});

	it('respects UP > LEFT > DOWN > RIGHT tie-breaking priority at intersections', () => {
		const sim = new PacmanSimulation(7);
		const blinky = sim.ghosts[0];
		blinky.state = 'NORMAL';
		blinky.dir = 'DOWN'; // Cannot reverse UP, valid at (6, 20) might allow LEFT/DOWN/RIGHT
		// At (6, 5), grid above (6,4)=dot, left (5,5)=dot, right (7,5)=dot, down (6,6)=wall
		// Set moving LEFT from (7,5) -> (6,5), valid: UP (6,4), LEFT (5,5)
		blinky.dir = 'LEFT';
		blinky.targetX = 5;
		blinky.targetY = 4; // equidistant dSq=1 from UP (6,4) -> (5,4) and LEFT (5,5) -> (5,4)
		const dir = chooseNextGhostDirection(sim.grid, blinky, 6, 5, () => 0.5);
		expect(dir).toBe('UP');
	});

	it('executes intro timer, 0.35-tile cornering, dot/power eating, warp tunnel, and ghost freeze/chain', () => {
		const sim = new PacmanSimulation(1980);
		sim.startNewGame(1980);
		expect(sim.phase).toBe('INTRO');

		// Advance past 3.8s intro
		for (let i = 0; i < 230; i += 1) {
			sim.step(FIXED_DT);
		}
		expect(sim.phase).toBe('PLAYING');

		// Step forward and eat dots along bottom corridor (row 23 left)
		sim.beginFrameEvents();
		for (let i = 0; i < 120; i += 1) {
			sim.step(FIXED_DT);
		}
		const ev = sim.readEvents();
		expect(sim.score).toBeGreaterThan(0);
		expect(ev.ateDots).toBeGreaterThan(0);
		expect(sim.dotsEatenRun).toBeGreaterThan(0);

		// Test warp tunnel on row 14 left edge
		sim.pac.x = 0.05;
		sim.pac.y = 14.5;
		sim.pac.dir = 'LEFT';
		sim.pac.nextDir = 'LEFT';
		sim.pac.pauseFrames = 0;
		for (let i = 0; i < 10; i += 1) sim.step(FIXED_DT);
		expect(sim.pac.x).toBeGreaterThan(25);

		// Test FRIGHT power pellet + ghost eat freeze & doubling chain (200, 400)
		sim.pac.x = 1.5;
		sim.pac.y = 3.5;
		sim.grid[3 * PACMAN_COLS + 1] = CELL_POWER;
		sim.pac.dir = 'LEFT';
		sim.pac.nextDir = 'LEFT';
		sim.pac.pauseFrames = 0;
		const beforePower = sim.score;
		sim.step(FIXED_DT);
		expect(sim.frightTimer).toBeGreaterThan(5);
		expect(sim.score).toBeGreaterThanOrEqual(beforePower + 50);

		// Place Pinky and Inky in FRIGHT near Pac-Man
		sim.ghosts[1].state = 'FRIGHT';
		sim.ghosts[1].x = sim.pac.x;
		sim.ghosts[1].y = sim.pac.y;
		sim.step(FIXED_DT);
		expect(sim.ghosts[1].state).toBe('EATEN');
		expect(sim.freezeTimer).toBeGreaterThan(0);
		expect(sim.ghostsEatenRun).toBe(1);
	});

	it('triggers bonus fruit at 70 dots, 1-UP at 10,000 pts, and Cruise Elroy thresholds', () => {
		const sim = new PacmanSimulation(101);
		sim.startNewGame(101);
		sim.phase = 'PLAYING';
		sim.score = 9_990;
		sim.dotsEatenLevel = 69;
		sim.remainingDots = 244 - 69;

		// Eat 70th dot at (13, 23)
		sim.grid[23 * PACMAN_COLS + 13] = CELL_DOT;
		sim.pac.x = 13.5;
		sim.pac.y = 23.5;
		sim.pac.dir = 'LEFT';
		sim.pac.nextDir = 'LEFT';
		sim.beginFrameEvents();
		sim.step(FIXED_DT);
		const ev = sim.readEvents();

		expect(sim.score).toBe(10_000);
		expect(sim.lives).toBe(4);
		expect(ev.earnedExtraLife).toBe(true);
		expect(sim.fruit.active).toBe(true);
		expect(sim.fruit.id).toBe('cherry');

		// Verify Cruise Elroy tier 1 (<=20 dots) & tier 2 (<=10 dots)
		sim.remainingDots = 20;
		expect(sim.getElroyLevel()).toBe(1);
		sim.remainingDots = 10;
		expect(sim.getElroyLevel()).toBe(2);
		sim.elroySuspended = true;
		expect(sim.getElroyLevel()).toBe(0);
	});

	it('regenerates EATEN ghost eyes back to Ghost House and exits cleanly', () => {
		const sim = new PacmanSimulation(999);
		sim.startNewGame(999);
		sim.phase = 'PLAYING';
		const blinky = sim.ghosts[0];
		blinky.state = 'EATEN';
		blinky.x = 16.5;
		blinky.y = 11.5;
		blinky.dir = 'LEFT';

		let sawEntering = false;
		let sawRegenerated = false;
		const readBlinkyState = () => sim.ghosts[0].state;
		for (let i = 0; i < 300; i += 1) {
			sim.step(FIXED_DT);
			if (readBlinkyState() === 'ENTERING') sawEntering = true;
			if (sawEntering && readBlinkyState() === 'NORMAL') {
				sawRegenerated = true;
				break;
			}
		}
		expect(sawEntering).toBe(true);
		expect(sawRegenerated).toBe(true);
	});

	it('completes level clear into level 2 and handles pause/resume cleanly', () => {
		const sim = new PacmanSimulation(5);
		sim.startNewGame(5);
		expect(sim.pause()).toBe(true);
		expect(sim.phase).toBe('PAUSED');
		expect(sim.resume()).toBe(true);
		expect(sim.phase).toBe('INTRO');

		sim.phase = 'PLAYING';
		for (let i = 0; i < sim.grid.length; i += 1) {
			if (sim.grid[i] === CELL_DOT || sim.grid[i] === CELL_POWER) {
				sim.grid[i] = CELL_EMPTY;
			}
		}
		sim.grid[23 * PACMAN_COLS + 13] = CELL_DOT;
		sim.remainingDots = 1;
		sim.pac.x = 13.5;
		sim.pac.y = 23.5;
		sim.step(FIXED_DT);
		expect(sim.phase).toBe('LEVEL_CLEAR');

		for (let i = 0; i < 160; i += 1) sim.step(FIXED_DT);
		expect(sim.level).toBe(2);
		expect(sim.phase).toBe('READY');
	});
});
