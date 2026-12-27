import { GRID_COLS } from '#lib/games/ricochet-breaker/game/constants.js';
import type { BrickKind, PickupKind } from '#lib/games/ricochet-breaker/game/types.js';

export interface GeneratedBrickSpec {
	readonly col: number;
	readonly hp: number;
	readonly kind: BrickKind;
}

export interface GeneratedPickupSpec {
	readonly col: number;
	readonly kind: PickupKind;
}

export interface GeneratedRow {
	readonly bricks: readonly GeneratedBrickSpec[];
	readonly pickups: readonly GeneratedPickupSpec[];
}

/**
 * Generates one balanced descent row: always includes 1 guaranteed `+1` ball orb,
 * scaling brick HP, and periodic Armored, Bomb (3x3), Laser (Row/Col), and Scatter pickups.
 */
export function generateDescentRow(turn: number, rng: () => number = Math.random): GeneratedRow {
	const safeTurn = Math.max(1, Math.floor(turn));
	const orbCol = Math.floor(Math.max(0, Math.min(0.999999, rng())) * GRID_COLS);

	const bricks: GeneratedBrickSpec[] = [];
	const pickups: GeneratedPickupSpec[] = [{ col: orbCol, kind: 'plus_ball' }];

	const specialCol =
		safeTurn >= 2 && rng() < 0.42 ? (orbCol + 2 + Math.floor(rng() * 3)) % GRID_COLS : -1;
	let placedBricks = 0;

	for (let c = 0; c < GRID_COLS; c += 1) {
		if (c === orbCol) continue;
		if (c === specialCol) {
			const r = rng();
			const kind: PickupKind = r < 0.4 ? 'laser_row' : r < 0.72 ? 'laser_col' : 'scatter';
			pickups.push({ col: c, kind });
			continue;
		}

		const fillChance = Math.min(0.76, 0.52 + safeTurn * 0.012);
		if (rng() < fillChance) {
			const isArmored = safeTurn >= 3 && rng() < 0.16;
			const isBomb = !isArmored && safeTurn >= 2 && rng() < 0.1;
			const kind: BrickKind = isArmored ? 'armored' : isBomb ? 'bomb' : 'normal';
			const baseHp = isArmored
				? Math.round(safeTurn * 1.85 + rng() * Math.max(2, safeTurn * 0.4))
				: Math.max(1, Math.round(safeTurn * (0.9 + rng() * 0.6)));
			bricks.push({ col: c, hp: baseHp, kind });
			placedBricks += 1;
		}
	}

	if (placedBricks === 0) {
		const fallbackCol = (orbCol + 1) % GRID_COLS;
		bricks.push({ col: fallbackCol, hp: safeTurn, kind: 'normal' });
	}

	return { bricks, pickups };
}
