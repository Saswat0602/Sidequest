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
	}
];

export function isShooterArenaId(value: unknown): value is ShooterArenaId {
	return value === 'warehouse' || value === 'foundry';
}

export function getShooterArena(id: ShooterArenaId): ShooterArenaDef {
	return SHOOTER_ARENAS.find((arena) => arena.id === id) ?? SHOOTER_ARENAS[0];
}
