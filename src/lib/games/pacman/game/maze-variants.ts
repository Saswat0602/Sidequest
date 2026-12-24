export type PacmanMazeId = 'classic' | 'remix' | 'speed';
export type PacmanThemeId = 'carbon' | 'blueprint' | 'amber';

export interface PacmanMazeOption {
	readonly id: PacmanMazeId;
	readonly label: string;
	readonly badge: string;
}

export interface PacmanThemePalette {
	readonly id: PacmanThemeId;
	readonly label: string;
	readonly bgNight: string;
	readonly bgDay: string;
	readonly wallFillNight: string;
	readonly wallFillDay: string;
	readonly wallStrokeNight: string;
	readonly wallStrokeDay: string;
	readonly door: string;
	readonly dot: string;
	readonly calloutBg: string;
	readonly calloutBorder: string;
	readonly ghostCalloutInk: string;
	readonly fruitCalloutInk: string;
	readonly readyInk: string;
}

export const PACMAN_MAZE_OPTIONS: readonly PacmanMazeOption[] = [
	{ id: 'classic', label: 'Classic 1980', badge: 'Ranked' },
	{ id: 'remix', label: 'Remix', badge: 'Unranked' },
	{ id: 'speed', label: 'Speed', badge: '1.15×' }
];

export const PACMAN_THEME_IDS: readonly PacmanThemeId[] = ['carbon', 'blueprint', 'amber'];

export const PACMAN_THEME_PALETTES: Readonly<Record<PacmanThemeId, PacmanThemePalette>> = {
	carbon: {
		id: 'carbon',
		label: 'Arcade Carbon',
		bgNight: '#0b0e16',
		bgDay: '#121824',
		wallFillNight: 'rgba(37, 83, 135, 0.24)',
		wallFillDay: 'rgba(56, 105, 184, 0.22)',
		wallStrokeNight: '#4380e3',
		wallStrokeDay: '#3568bd',
		door: '#e594d4',
		dot: '#f2c6a0',
		calloutBg: 'rgba(11, 14, 22, 0.90)',
		calloutBorder: 'rgba(124, 215, 239, 0.55)',
		ghostCalloutInk: '#8ce0f5',
		fruitCalloutInk: '#f0a6de',
		readyInk: '#f5c948'
	},
	blueprint: {
		id: 'blueprint',
		label: 'Blueprint',
		bgNight: '#0f1b2b',
		bgDay: '#17304d',
		wallFillNight: 'rgba(162, 196, 228, 0.16)',
		wallFillDay: 'rgba(204, 226, 246, 0.18)',
		wallStrokeNight: '#8ebce6',
		wallStrokeDay: '#c2dcf5',
		door: '#e8d7a6',
		dot: '#f7f3e8',
		calloutBg: 'rgba(15, 27, 43, 0.92)',
		calloutBorder: 'rgba(194, 220, 245, 0.6)',
		ghostCalloutInk: '#e3f1ff',
		fruitCalloutInk: '#f5dda0',
		readyInk: '#f5e2a0'
	},
	amber: {
		id: 'amber',
		label: 'Amber',
		bgNight: '#16130f',
		bgDay: '#241e17',
		wallFillNight: 'rgba(181, 125, 58, 0.22)',
		wallFillDay: 'rgba(204, 145, 72, 0.20)',
		wallStrokeNight: '#cf9652',
		wallStrokeDay: '#dfa968',
		door: '#e3be91',
		dot: '#f5e4c8',
		calloutBg: 'rgba(22, 19, 15, 0.92)',
		calloutBorder: 'rgba(223, 169, 104, 0.6)',
		ghostCalloutInk: '#f7cf92',
		fruitCalloutInk: '#f0b695',
		readyInk: '#f5c948'
	}
};

export function isPacmanMazeId(raw: unknown): raw is PacmanMazeId {
	return raw === 'classic' || raw === 'remix' || raw === 'speed';
}

export function isPacmanThemeId(raw: unknown): raw is PacmanThemeId {
	return raw === 'carbon' || raw === 'blueprint' || raw === 'amber';
}

/**
 * Remix 28x31 layout: keeps ghost house (rows 11-16), tunnel (row 14), and spawn (row 23)
 * identical while opening flanking corridors and reshaped quadrants.
 */
export const REMIX_MAZE_TEMPLATE: readonly string[] = [
	'############################',
	'#o...##..............##...o#',
	'#.##.##.############.##.##.#',
	'#.##....##........##....##.#',
	'#.######.##.####.##.######.#',
	'#...........####...........#',
	'#.###.#####.####.#####.###.#',
	'#.#...#..............#...#.#',
	'#.#.#.#.#####..#####.#.#.#.#',
	'#...##....##.##.##....##...#',
	'######.##.##.##.##.##.######',
	'     #.##          ##.#     ',
	'     #.## ###--### ##.#     ',
	'######.## #HHHHHH# ##.######',
	'TTTTTT.   #HHHHHH#   .TTTTTT',
	'######.## #HHHHHH# ##.######',
	'     #.## ######## ##.#     ',
	'     #.##          ##.#     ',
	'######.## ###..### ##.######',
	'#......##...####...##......#',
	'#.####.####.####.####.####.#',
	'#o...#................#...o#',
	'####.#.##.###..###.##.#.####',
	'#......##...    ...##......#',
	'#.#####.#.##.##.##.#.#####.#',
	'#.#.......##.##.##.......#.#',
	'#.#.#####.##.##.##.#####.#.#',
	'#.#.#..................#.#.#',
	'#...#.################.#...#',
	'#..........................#',
	'############################'
];

/**
 * Speed 28x31 layout: wide express straightaways and crisp loops tuned for 1.15x pace runs.
 */
export const SPEED_MAZE_TEMPLATE: readonly string[] = [
	'############################',
	'#o........................o#',
	'#.#####.####.##.####.#####.#',
	'#.#...#.#....##....#.#...#.#',
	'#.#.#.#.#.##.##.##.#.#.#.#.#',
	'#..........................#',
	'###.##.##.########.##.##.###',
	'#...##.##....##....##.##...#',
	'#.####.#####.##.#####.####.#',
	'#..........................#',
	'#####.##.####..####.##.#####',
	'     #.##          ##.#     ',
	'     #.## ###--### ##.#     ',
	'######.## #HHHHHH# ##.######',
	'TTTTTT.   #HHHHHH#   .TTTTTT',
	'######.## #HHHHHH# ##.######',
	'     #.## ######## ##.#     ',
	'     #.##          ##.#     ',
	'#####.##.####..####.##.#####',
	'#..........................#',
	'#.####.####.####.####.####.#',
	'#.#..#......####......#..#.#',
	'#.#..#.####.####.####.#..#.#',
	'#o.....##...    ...##.....o#',
	'#.####.##.########.##.####.#',
	'#.#....##..........##....#.#',
	'#.#.######.######.######.#.#',
	'#.#......................#.#',
	'#.########.######.########.#',
	'#..........................#',
	'############################'
];
