import { isRedZoneTile, isWalkableForGhost } from '#lib/games/pacman/game/maze.js';
import { DIR_DX, DIR_DY, DIR_PRIORITY, OPPOSITE_DIR } from '#lib/games/pacman/game/rules.js';
import type { Direction, GhostEntity, PacEntity, WaveMode } from '#lib/games/pacman/game/types.js';

const FRIGHT_DIR_SCRATCH: Direction[] = ['NONE', 'NONE', 'NONE', 'NONE'];

/**
 * Computes and writes the authentic 1980 arcade target tile directly into `ghost.targetX/Y`
 * (zero per-frame heap allocations, preserving Pinky & Inky UP-direction overflow quirks).
 */
export function updateGhostTarget(
	ghost: GhostEntity,
	pac: PacEntity,
	blinky: GhostEntity,
	globalMode: WaveMode,
	elroyLevel: 0 | 1 | 2
): void {
	if (ghost.state === 'EATEN') {
		ghost.targetX = 13;
		ghost.targetY = 11;
		return;
	}

	const pacCol = Math.floor(pac.x);
	const pacRow = Math.floor(pac.y);
	const elroy = ghost.id === 'blinky' ? elroyLevel : 0;
	const effectiveMode: WaveMode = globalMode === 'SCATTER' && elroy === 0 ? 'SCATTER' : 'CHASE';

	if (effectiveMode === 'SCATTER') {
		ghost.targetX = ghost.scatterX;
		ghost.targetY = ghost.scatterY;
		return;
	}

	if (ghost.id === 'blinky') {
		ghost.targetX = pacCol;
		ghost.targetY = pacRow;
		return;
	}

	const pacDx = DIR_DX[pac.dir];
	const pacDy = DIR_DY[pac.dir];

	if (ghost.id === 'pinky') {
		// Authentic 1980 UP-direction overflow quirk: (-4, -4)
		if (pac.dir === 'UP') {
			ghost.targetX = pacCol - 4;
			ghost.targetY = pacRow - 4;
		} else {
			ghost.targetX = pacCol + pacDx * 4;
			ghost.targetY = pacRow + pacDy * 4;
		}
		return;
	}

	if (ghost.id === 'inky') {
		// Authentic 1980 UP-direction overflow quirk on 2-ahead pivot
		const pivX = pac.dir === 'UP' ? pacCol - 2 : pacCol + pacDx * 2;
		const pivY = pac.dir === 'UP' ? pacRow - 2 : pacRow + pacDy * 2;
		const bCol = Math.floor(blinky.x);
		const bRow = Math.floor(blinky.y);
		ghost.targetX = bCol + 2 * (pivX - bCol);
		ghost.targetY = bRow + 2 * (pivY - bRow);
		return;
	}

	// Clyde: chase outside 8-tile radius, scatter to bottom-left corner inside 8 tiles
	const gCol = Math.floor(ghost.x);
	const gRow = Math.floor(ghost.y);
	const distSq = (gCol - pacCol) * (gCol - pacCol) + (gRow - pacRow) * (gRow - pacRow);
	if (distSq > 64) {
		ghost.targetX = pacCol;
		ghost.targetY = pacRow;
	} else {
		ghost.targetX = ghost.scatterX;
		ghost.targetY = ghost.scatterY;
	}
}

/**
 * Selects the next direction at a tile center honoring strict `UP > LEFT > DOWN > RIGHT`
 * priority, Red-Zone upward turn restrictions, and deterministic RNG during FRIGHT mode.
 */
export function chooseNextGhostDirection(
	grid: Uint8Array,
	ghost: GhostEntity,
	col: number,
	row: number,
	rng: () => number
): Direction {
	const opposite = OPPOSITE_DIR[ghost.dir];
	const redZoneBlocked = ghost.state === 'NORMAL' && isRedZoneTile(col, row);

	if (ghost.state === 'FRIGHT') {
		let count = 0;
		for (let i = 0; i < DIR_PRIORITY.length; i += 1) {
			const dn = DIR_PRIORITY[i];
			if (dn === opposite) continue;
			if (isWalkableForGhost(grid, col + DIR_DX[dn], row + DIR_DY[dn], ghost.state)) {
				FRIGHT_DIR_SCRATCH[count] = dn;
				count += 1;
			}
		}
		if (count === 0) return ghost.dir;
		const idx = Math.min(count - 1, Math.floor(rng() * count));
		return FRIGHT_DIR_SCRATCH[idx];
	}

	let bestDir: Direction = ghost.dir;
	let bestDist = Number.POSITIVE_INFINITY;
	for (let i = 0; i < DIR_PRIORITY.length; i += 1) {
		const dn = DIR_PRIORITY[i];
		if (dn === opposite) continue;
		if (dn === 'UP' && redZoneBlocked) continue;
		const nc = col + DIR_DX[dn];
		const nr = row + DIR_DY[dn];
		if (!isWalkableForGhost(grid, nc, nr, ghost.state)) continue;
		const dx = nc - ghost.targetX;
		const dy = nr - ghost.targetY;
		const dSq = dx * dx + dy * dy;
		// Strict `<` preserves UP > LEFT > DOWN > RIGHT tie-breaking priority
		if (dSq < bestDist) {
			bestDist = dSq;
			bestDir = dn;
		}
	}
	return bestDir;
}
