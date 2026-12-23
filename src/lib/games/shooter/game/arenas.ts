import type { ShooterArenaDef, ShooterArenaId } from '#lib/games/shooter/game/types.js';

export const SHOOTER_ARENA_WIDTH = 1200;
export const SHOOTER_ARENA_HEIGHT = 800;
export const SHOOTER_WALL_THICKNESS = 24;

export const SHOOTER_ARENAS: readonly ShooterArenaDef[] = [
	{
		id: 'warehouse',
		name: 'Warehouse Sector',
		tagline: 'Cross-aisle crate stacks and central choke corridors with explosive fuel drums.',
		width: SHOOTER_ARENA_WIDTH,
		height: SHOOTER_ARENA_HEIGHT,
		playerSpawn: { x: 600, y: 400 },
		covers: [
			{ x: 250, y: 170, w: 128, h: 48 },
			{ x: 822, y: 170, w: 128, h: 48 },
			{ x: 250, y: 582, w: 128, h: 48 },
			{ x: 822, y: 582, w: 128, h: 48 },
			{ x: 430, y: 318, w: 44, h: 164 },
			{ x: 726, y: 318, w: 44, h: 164 }
		],
		barrels: [
			{ id: 'w-nw', x: 196, y: 268 },
			{ id: 'w-ne', x: 1004, y: 268 },
			{ id: 'w-sw', x: 196, y: 532 },
			{ id: 'w-se', x: 1004, y: 532 },
			{ id: 'w-top', x: 600, y: 152 },
			{ id: 'w-bot', x: 600, y: 648 }
		],
		enemySpawns: [
			{ x: 96, y: 96 },
			{ x: 600, y: 74 },
			{ x: 1104, y: 96 },
			{ x: 1104, y: 704 },
			{ x: 600, y: 726 },
			{ x: 96, y: 704 }
		],
		parMedals: {
			bronze: 1_500,
			silver: 4_000,
			gold: 8_000
		}
	},
	{
		id: 'foundry',
		name: 'Foundry Yard',
		tagline: 'Staggered blast shields and high-risk railgun lanes flanked by cluster drums.',
		width: SHOOTER_ARENA_WIDTH,
		height: SHOOTER_ARENA_HEIGHT,
		playerSpawn: { x: 600, y: 400 },
		covers: [
			{ x: 330, y: 220, w: 140, h: 46 },
			{ x: 730, y: 220, w: 140, h: 46 },
			{ x: 528, y: 138, w: 144, h: 42 },
			{ x: 528, y: 620, w: 144, h: 42 },
			{ x: 330, y: 534, w: 140, h: 46 },
			{ x: 730, y: 534, w: 140, h: 46 },
			{ x: 186, y: 342, w: 46, h: 116 },
			{ x: 968, y: 342, w: 46, h: 116 }
		],
		barrels: [
			{ id: 'f-1', x: 280, y: 310 },
			{ id: 'f-2', x: 920, y: 310 },
			{ id: 'f-3', x: 280, y: 490 },
			{ id: 'f-4', x: 920, y: 490 },
			{ id: 'f-5', x: 486, y: 286 },
			{ id: 'f-6', x: 714, y: 286 },
			{ id: 'f-7', x: 486, y: 514 },
			{ id: 'f-8', x: 714, y: 514 }
		],
		enemySpawns: [
			{ x: 84, y: 150 },
			{ x: 410, y: 74 },
			{ x: 790, y: 74 },
			{ x: 1116, y: 150 },
			{ x: 1116, y: 650 },
			{ x: 790, y: 726 },
			{ x: 410, y: 726 },
			{ x: 84, y: 650 }
		],
		parMedals: {
			bronze: 1_800,
			silver: 4_600,
			gold: 9_200
		}
	},
	{
		id: 'reactor',
		name: 'Reactor Hall',
		tagline: 'Circle the cooling towers or cut across the exposed core.',
		width: SHOOTER_ARENA_WIDTH,
		height: SHOOTER_ARENA_HEIGHT,
		playerSpawn: { x: 600, y: 400 },
		covers: [
			{ x: 386, y: 186, w: 92, h: 92 },
			{ x: 722, y: 186, w: 92, h: 92 },
			{ x: 386, y: 522, w: 92, h: 92 },
			{ x: 722, y: 522, w: 92, h: 92 },
			{ x: 202, y: 316, w: 52, h: 168 },
			{ x: 946, y: 316, w: 52, h: 168 },
			{ x: 528, y: 286, w: 144, h: 40 },
			{ x: 528, y: 474, w: 144, h: 40 }
		],
		barrels: [
			{ id: 'r-n', x: 600, y: 182 },
			{ id: 'r-s', x: 600, y: 618 },
			{ id: 'r-w', x: 336, y: 400 },
			{ id: 'r-e', x: 864, y: 400 },
			{ id: 'r-nw', x: 246, y: 212 },
			{ id: 'r-se', x: 954, y: 588 }
		],
		enemySpawns: [
			{ x: 82, y: 400 },
			{ x: 302, y: 86 },
			{ x: 898, y: 86 },
			{ x: 1118, y: 400 },
			{ x: 898, y: 714 },
			{ x: 302, y: 714 }
		],
		parMedals: { bronze: 1700, silver: 4400, gold: 8800 }
	},
	{
		id: 'courtyard',
		name: 'Courtyard',
		tagline: 'Weave between stone pillars and flank the long central walk.',
		width: SHOOTER_ARENA_WIDTH,
		height: SHOOTER_ARENA_HEIGHT,
		playerSpawn: { x: 600, y: 400 },
		covers: [
			{ x: 188, y: 164, w: 68, h: 68 },
			{ x: 944, y: 164, w: 68, h: 68 },
			{ x: 188, y: 568, w: 68, h: 68 },
			{ x: 944, y: 568, w: 68, h: 68 },
			{ x: 354, y: 248, w: 56, h: 218 },
			{ x: 790, y: 334, w: 56, h: 218 },
			{ x: 514, y: 152, w: 172, h: 48 },
			{ x: 514, y: 600, w: 172, h: 48 }
		],
		barrels: [
			{ id: 'c-nw', x: 302, y: 186 },
			{ id: 'c-ne', x: 898, y: 186 },
			{ id: 'c-sw', x: 302, y: 614 },
			{ id: 'c-se', x: 898, y: 614 },
			{ id: 'c-w', x: 378, y: 526 },
			{ id: 'c-e', x: 822, y: 274 }
		],
		enemySpawns: [
			{ x: 84, y: 300 },
			{ x: 84, y: 500 },
			{ x: 416, y: 76 },
			{ x: 784, y: 76 },
			{ x: 1116, y: 300 },
			{ x: 1116, y: 500 },
			{ x: 416, y: 724 },
			{ x: 784, y: 724 }
		],
		parMedals: { bronze: 1900, silver: 4800, gold: 9600 }
	}
];

// Stable wire values for stored run summaries, independent of menu order.
export const ARENA_CODE: Readonly<Record<ShooterArenaId, number>> = {
	warehouse: 0,
	foundry: 1,
	reactor: 2,
	courtyard: 3
};

export function isShooterArenaId(value: unknown): value is ShooterArenaId {
	return typeof value === 'string' && Object.hasOwn(ARENA_CODE, value);
}

export function getShooterArena(id: ShooterArenaId): ShooterArenaDef {
	return SHOOTER_ARENAS.find((arena) => arena.id === id) ?? SHOOTER_ARENAS[0];
}
