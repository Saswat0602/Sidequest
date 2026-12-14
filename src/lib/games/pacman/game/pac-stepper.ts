import { isWalkableForPac, PACMAN_COLS } from '#lib/games/pacman/game/maze.js';
import {
	DIR_DX,
	DIR_DY,
	getFruitForLevel,
	getSpeedRatios,
	OPPOSITE_DIR,
	PACMAN_BASE_SPEED
} from '#lib/games/pacman/game/rules.js';
import type {
	FreezeInfoState,
	FruitPopupState,
	FruitState,
	GhostEntity,
	PacEntity
} from '#lib/games/pacman/game/types.js';

export function createInitialPacEntity(): PacEntity {
	return {
		x: 14.0,
		y: 23.5,
		prevX: 14.0,
		prevY: 23.5,
		dir: 'LEFT',
		nextDir: 'LEFT',
		mouth: 0.2,
		pauseFrames: 0,
		moving: false
	};
}

export function createInitialFruitState(): FruitState {
	return {
		active: false,
		id: 'cherry',
		pts: 100,
		color: '#d94440',
		timer: 0
	};
}

export function createInitialFreezeInfo(): FreezeInfoState {
	return {
		active: false,
		x: 0,
		y: 0,
		pts: 0,
		ghostId: 'blinky'
	};
}

export function spawnBonusFruit(fruit: FruitState, level: number): void {
	const spec = getFruitForLevel(level);
	fruit.active = true;
	fruit.id = spec.id;
	fruit.pts = spec.pts;
	fruit.color = spec.color;
	fruit.timer = 9.5;
}

/**
 * Advances Pac-Man's grid movement, corner buffering, wall clamping, and warp-tunnel wrapping.
 * Returns `false` if Pac-Man is currently in an authentic dot/energizer eat-pause frame.
 */
export function stepPacMovement(
	p: PacEntity,
	grid: Uint8Array,
	level: number,
	frightActive: boolean,
	dt: number
): boolean {
	p.prevX = p.x;
	p.prevY = p.y;
	if (p.pauseFrames > 0) {
		p.pauseFrames -= 1;
		return false;
	}

	const ratios = getSpeedRatios(level);
	const spd = PACMAN_BASE_SPEED * (frightActive ? ratios.pacFright : ratios.pac);

	if (p.nextDir !== 'NONE' && p.nextDir === OPPOSITE_DIR[p.dir]) {
		p.dir = p.nextDir;
	}

	const c = Math.floor(p.x);
	const r = Math.floor(p.y);
	const cx = c + 0.5;
	const cy = r + 0.5;

	if (p.nextDir !== 'NONE' && p.nextDir !== p.dir) {
		const ndx = DIR_DX[p.nextDir];
		const ndy = DIR_DY[p.nextDir];
		if (
			isWalkableForPac(grid, c + ndx, r + ndy) &&
			Math.abs(p.x - cx) <= 0.35 &&
			Math.abs(p.y - cy) <= 0.35
		) {
			p.x = cx;
			p.y = cy;
			p.dir = p.nextDir;
		}
	}

	const dx = DIR_DX[p.dir];
	const dy = DIR_DY[p.dir];
	const nx = p.x + dx * spd * dt;
	const ny = p.y + dy * spd * dt;
	const aheadWalkable = isWalkableForPac(grid, c + dx, r + dy);

	p.moving = true;
	if (!aheadWalkable) {
		if ((dx > 0 && nx > cx) || (dx < 0 && nx < cx)) {
			p.x = cx;
			p.moving = false;
		} else {
			p.x = nx;
		}
		if ((dy > 0 && ny > cy) || (dy < 0 && ny < cy)) {
			p.y = cy;
			p.moving = false;
		} else {
			p.y = ny;
		}
	} else {
		p.x = nx;
		p.y = ny;
		const snapFactor = Math.min(1, 24 * dt);
		if (dx !== 0) p.y += (cy - p.y) * snapFactor;
		if (dy !== 0) p.x += (cx - p.x) * snapFactor;
	}

	if (p.x < 0) {
		p.x += PACMAN_COLS;
		p.prevX = p.x;
	} else if (p.x >= PACMAN_COLS) {
		p.x -= PACMAN_COLS;
		p.prevX = p.x;
	}

	if (p.moving) p.mouth += dt * 16;
	return true;
}

export function resetPacEntity(pac: PacEntity, afterDeath: boolean): void {
	pac.x = 14.0;
	pac.y = 23.5;
	pac.prevX = 14.0;
	pac.prevY = 23.5;
	pac.dir = 'LEFT';
	if (!afterDeath) pac.nextDir = 'LEFT';
	pac.mouth = 0.2;
	pac.pauseFrames = 0;
	pac.moving = false;
}

export function stepFruitEntity(
	pac: PacEntity,
	fruit: FruitState,
	popup: FruitPopupState,
	dt: number
): number {
	if (!fruit.active) return 0;
	fruit.timer -= dt;
	if (Math.hypot(pac.x - 14.0, pac.y - 17.5) < 0.75) {
		const pts = fruit.pts;
		popup.active = true;
		popup.pts = pts;
		popup.timer = 2.0;
		fruit.active = false;
		return pts;
	}
	if (fruit.timer <= 0) fruit.active = false;
	return 0;
}

/**
 * Checks Pac-Man vs Ghost contact; returns the eaten GhostEntity on FRIGHT hit,
 * `'died'` on lethal collision, or `null` when clear.
 */
export function findPacGhostCollision(
	pac: PacEntity,
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity]
): GhostEntity | 'died' | null {
	const pacCol = Math.floor(pac.x);
	const pacRow = Math.floor(pac.y);
	for (let i = 0; i < 4; i += 1) {
		const g = ghosts[i];
		if (
			g.state === 'HOUSE' ||
			g.state === 'EXITING' ||
			g.state === 'ENTERING' ||
			g.state === 'EATEN'
		) {
			continue;
		}
		const sameTile = Math.floor(g.x) === pacCol && Math.floor(g.y) === pacRow;
		if (!sameTile && Math.hypot(g.x - pac.x, g.y - pac.y) >= 0.55) continue;
		return g.state === 'FRIGHT' ? g : 'died';
	}
	return null;
}
