import {
	REMIX_MAZE_TEMPLATE,
	SPEED_MAZE_TEMPLATE,
	type PacmanMazeId
} from '#lib/games/pacman/game/maze-variants.js';
import type { GhostState } from '#lib/games/pacman/game/types.js';

export const PACMAN_COLS = 28;
export const PACMAN_ROWS = 31;
export const PACMAN_TILE = 20;
export const PACMAN_WIDTH = PACMAN_COLS * PACMAN_TILE;
export const PACMAN_HEIGHT = PACMAN_ROWS * PACMAN_TILE;
export const PACMAN_TOTAL_SMALL_DOTS = 240;
export const PACMAN_TOTAL_POWER_PELLETS = 4;
export const PACMAN_TOTAL_PELLETS = PACMAN_TOTAL_SMALL_DOTS + PACMAN_TOTAL_POWER_PELLETS;

export const CELL_EMPTY = 0;
export const CELL_WALL = 1;
export const CELL_DOT = 2;
export const CELL_POWER = 3;
export const CELL_DOOR = 4;
export const CELL_HOUSE = 5;
export const CELL_TUNNEL = 6;

/**
 * Exact 28x31 canonical 1980 Pac-Man maze (240 small dots + 4 power pellets = 244).
 */
export const MAZE_TEMPLATE: readonly string[] = [
	'############################',
	'#............##............#',
	'#.####.#####.##.#####.####.#',
	'#o####.#####.##.#####.####o#',
	'#.####.#####.##.#####.####.#',
	'#..........................#',
	'#.####.##.########.##.####.#',
	'#.####.##.########.##.####.#',
	'#......##....##....##......#',
	'######.##### ## #####.######',
	'     #.##### ## #####.#     ',
	'     #.##          ##.#     ',
	'     #.## ###--### ##.#     ',
	'######.## #HHHHHH# ##.######',
	'TTTTTT.   #HHHHHH#   .TTTTTT',
	'######.## #HHHHHH# ##.######',
	'     #.## ######## ##.#     ',
	'     #.##          ##.#     ',
	'     #.## ######## ##.#     ',
	'######.## ######## ##.######',
	'#............##............#',
	'#.####.#####.##.#####.####.#',
	'#.####.#####.##.#####.####.#',
	'#o..##.......  .......##..o#',
	'###.##.##.########.##.##.###',
	'###.##.##.########.##.##.###',
	'#......##....##....##......#',
	'#.##########.##.##########.#',
	'#.##########.##.##########.#',
	'#..........................#',
	'############################'
];

export const RED_ZONE_COORDS: readonly (readonly [number, number])[] = [
	[12, 11],
	[15, 11],
	[12, 23],
	[15, 23]
];

export const RED_ZONE_MASK: Uint8Array = (() => {
	const mask = new Uint8Array(PACMAN_COLS * PACMAN_ROWS);
	for (const [col, row] of RED_ZONE_COORDS) {
		mask[row * PACMAN_COLS + col] = 1;
	}
	return mask;
})();

export function isRedZoneTile(col: number, row: number): boolean {
	if (col < 0 || col >= PACMAN_COLS || row < 0 || row >= PACMAN_ROWS) return false;
	return RED_ZONE_MASK[row * PACMAN_COLS + col] === 1;
}

function charToCellCode(ch: string): number {
	switch (ch) {
		case '#':
			return CELL_WALL;
		case '.':
			return CELL_DOT;
		case 'o':
			return CELL_POWER;
		case '-':
			return CELL_DOOR;
		case 'H':
			return CELL_HOUSE;
		case 'T':
			return CELL_TUNNEL;
		default:
			return CELL_EMPTY;
	}
}

export function getMazeTemplate(mazeId: PacmanMazeId = 'classic'): readonly string[] {
	if (mazeId === 'remix') return REMIX_MAZE_TEMPLATE;
	if (mazeId === 'speed') return SPEED_MAZE_TEMPLATE;
	return MAZE_TEMPLATE;
}

export function createMazeGrid(
	target?: Uint8Array,
	mazeId: PacmanMazeId = 'classic'
): {
	readonly grid: Uint8Array;
	readonly smallDots: number;
	readonly powerPellets: number;
	readonly totalDots: number;
} {
	const grid = target ?? new Uint8Array(PACMAN_COLS * PACMAN_ROWS);
	const template = getMazeTemplate(mazeId);
	let smallDots = 0;
	let powerPellets = 0;
	for (let r = 0; r < PACMAN_ROWS; r += 1) {
		const row = template[r];
		for (let c = 0; c < PACMAN_COLS; c += 1) {
			const code = charToCellCode(row[c] ?? ' ');
			grid[r * PACMAN_COLS + c] = code;
			if (code === CELL_DOT) smallDots += 1;
			else if (code === CELL_POWER) powerPellets += 1;
		}
	}
	return {
		grid,
		smallDots,
		powerPellets,
		totalDots: smallDots + powerPellets
	};
}

export function getMazeCell(grid: Uint8Array, col: number, row: number): number {
	if (row === 14 && (col < 0 || col >= PACMAN_COLS)) return CELL_TUNNEL;
	if (row < 0 || row >= PACMAN_ROWS || col < 0 || col >= PACMAN_COLS) return CELL_WALL;
	return grid[row * PACMAN_COLS + col];
}

export function isWalkableForPac(grid: Uint8Array, col: number, row: number): boolean {
	const cell = getMazeCell(grid, col, row);
	return cell !== CELL_WALL && cell !== CELL_DOOR && cell !== CELL_HOUSE;
}

export function isWalkableForGhost(
	grid: Uint8Array,
	col: number,
	row: number,
	ghostState: GhostState
): boolean {
	const cell = getMazeCell(grid, col, row);
	if (cell === CELL_WALL) return false;
	if (cell === CELL_DOOR || cell === CELL_HOUSE) {
		return ghostState === 'EXITING' || ghostState === 'ENTERING';
	}
	return true;
}
