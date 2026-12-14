import {
	chooseNextGhostDirection,
	updateGhostTarget
} from '#lib/games/pacman/ai/ghost-targeting.js';
import { PACMAN_COLS } from '#lib/games/pacman/game/maze.js';
import {
	DIR_DX,
	DIR_DY,
	getSpeedRatios,
	OPPOSITE_DIR,
	PACMAN_BASE_SPEED
} from '#lib/games/pacman/game/rules.js';
import type { GhostEntity, PacEntity, WaveMode } from '#lib/games/pacman/game/types.js';

export function createInitialGhosts(
	lvl: number
): [GhostEntity, GhostEntity, GhostEntity, GhostEntity] {
	return [
		{
			id: 'blinky',
			name: 'BLINKY',
			color: '#d94440',
			x: 14.0,
			y: 11.5,
			prevX: 14.0,
			prevY: 11.5,
			dir: 'LEFT',
			state: 'NORMAL',
			scatterX: 25,
			scatterY: -3,
			targetX: 25,
			targetY: -3,
			dotLimit: 0,
			dotCount: 0,
			reversePending: false,
			lastDecisionCol: -999,
			lastDecisionRow: -999,
			bobDir: 1
		},
		{
			id: 'pinky',
			name: 'PINKY',
			color: '#e594d4',
			x: 14.0,
			y: 14.5,
			prevX: 14.0,
			prevY: 14.5,
			dir: 'DOWN',
			state: 'HOUSE',
			scatterX: 2,
			scatterY: -3,
			targetX: 2,
			targetY: -3,
			dotLimit: 0,
			dotCount: 0,
			reversePending: false,
			lastDecisionCol: -999,
			lastDecisionRow: -999,
			bobDir: 1
		},
		{
			id: 'inky',
			name: 'INKY',
			color: '#4eaec9',
			x: 12.0,
			y: 14.5,
			prevX: 12.0,
			prevY: 14.5,
			dir: 'UP',
			state: 'HOUSE',
			scatterX: 27,
			scatterY: 31,
			targetX: 27,
			targetY: 31,
			dotLimit: lvl === 1 ? 30 : 0,
			dotCount: 0,
			reversePending: false,
			lastDecisionCol: -999,
			lastDecisionRow: -999,
			bobDir: -1
		},
		{
			id: 'clyde',
			name: 'CLYDE',
			color: '#d9843b',
			x: 16.0,
			y: 14.5,
			prevX: 16.0,
			prevY: 14.5,
			dir: 'UP',
			state: 'HOUSE',
			scatterX: 0,
			scatterY: 31,
			targetX: 0,
			targetY: 31,
			dotLimit: lvl === 1 ? 60 : lvl === 2 ? 50 : 0,
			dotCount: 0,
			reversePending: false,
			lastDecisionCol: -999,
			lastDecisionRow: -999,
			bobDir: -1
		}
	];
}

export function resetGhostSlot(g: GhostEntity, lvl: number): void {
	g.reversePending = false;
	g.lastDecisionCol = -999;
	g.lastDecisionRow = -999;
	g.dotCount = 0;
	g.targetX = g.scatterX;
	g.targetY = g.scatterY;
	if (g.id === 'blinky') {
		g.x = 14.0;
		g.y = 11.5;
		g.dir = 'LEFT';
		g.state = 'NORMAL';
		g.dotLimit = 0;
		g.bobDir = 1;
	} else if (g.id === 'pinky') {
		g.x = 14.0;
		g.y = 14.5;
		g.dir = 'DOWN';
		g.state = 'HOUSE';
		g.dotLimit = 0;
		g.bobDir = 1;
	} else if (g.id === 'inky') {
		g.x = 12.0;
		g.y = 14.5;
		g.dir = 'UP';
		g.state = 'HOUSE';
		g.dotLimit = lvl === 1 ? 30 : 0;
		g.bobDir = -1;
	} else {
		g.x = 16.0;
		g.y = 14.5;
		g.dir = 'UP';
		g.state = 'HOUSE';
		g.dotLimit = lvl === 1 ? 60 : lvl === 2 ? 50 : 0;
		g.bobDir = -1;
	}
	g.prevX = g.x;
	g.prevY = g.y;
}

function stepHouseBob(g: GhostEntity, dt: number): void {
	g.y += g.bobDir * 2.2 * dt;
	if (g.y > 15.0) {
		g.y = 15.0;
		g.bobDir = -1;
		g.dir = 'UP';
	} else if (g.y < 14.0) {
		g.y = 14.0;
		g.bobDir = 1;
		g.dir = 'DOWN';
	}
}

function stepGhostExiting(g: GhostEntity, dt: number, frightActive: boolean): boolean {
	const exitSpd = PACMAN_BASE_SPEED * 0.45;
	if (Math.abs(g.x - 14.0) > 0.08) {
		g.x += Math.sign(14.0 - g.x) * exitSpd * dt;
		g.dir = g.x < 14.0 ? 'RIGHT' : 'LEFT';
		return false;
	}
	g.x = 14.0;
	g.y -= exitSpd * dt;
	g.dir = 'UP';
	if (g.y <= 11.5) {
		g.y = 11.5;
		g.dir = 'LEFT';
		g.state = frightActive ? 'FRIGHT' : 'NORMAL';
		g.lastDecisionCol = -999;
		g.lastDecisionRow = -999;
		return g.id === 'clyde';
	}
	return false;
}

function stepGhostEntering(g: GhostEntity, dt: number): void {
	const enterSpd = PACMAN_BASE_SPEED * 1.4;
	if (Math.abs(g.x - 14.0) > 0.08) {
		g.x += Math.sign(14.0 - g.x) * enterSpd * dt;
		return;
	}
	g.x = 14.0;
	g.y += enterSpd * dt;
	g.dir = 'DOWN';
	if (g.y >= 14.5) {
		g.y = 14.5;
		g.state = 'EXITING';
	}
}

export interface GhostStepContext {
	readonly grid: Uint8Array;
	readonly pac: PacEntity;
	readonly blinky: GhostEntity;
	readonly level: number;
	readonly globalMode: WaveMode;
	readonly frightActive: boolean;
	readonly elroyLevel: 0 | 1 | 2;
	readonly rng: () => number;
}

/**
 * Advances a single ghost by `dt` seconds. Returns `true` if Clyde finished exiting the house.
 */
export function stepSingleGhost(g: GhostEntity, dt: number, ctx: GhostStepContext): boolean {
	g.prevX = g.x;
	g.prevY = g.y;

	if (g.state === 'HOUSE') {
		stepHouseBob(g, dt);
		return false;
	}
	if (g.state === 'EXITING') {
		return stepGhostExiting(g, dt, ctx.frightActive);
	}
	if (g.state === 'ENTERING') {
		stepGhostEntering(g, dt);
		return false;
	}

	const ratios = getSpeedRatios(ctx.level);
	const c = Math.floor(g.x);
	const r = Math.floor(g.y);
	const inTunnel = r === 14 && (c <= 5 || c >= 22);

	let spdRatio = ratios.ghost;
	if (g.state === 'EATEN') spdRatio = 2.0;
	else if (inTunnel) spdRatio = ratios.tunnel;
	else if (g.state === 'FRIGHT') spdRatio = ratios.ghostFright;
	else if (g.id === 'blinky' && ctx.elroyLevel === 2) spdRatio = ratios.elroy2;
	else if (g.id === 'blinky' && ctx.elroyLevel === 1) spdRatio = ratios.elroy1;

	const spd = PACMAN_BASE_SPEED * spdRatio;
	if (g.state === 'EATEN' && Math.hypot(g.x - 14.0, g.y - 11.5) < 0.35) {
		g.x = 14.0;
		g.y = 11.5;
		g.state = 'ENTERING';
		return false;
	}

	if (g.reversePending) {
		g.dir = OPPOSITE_DIR[g.dir];
		g.reversePending = false;
		g.lastDecisionCol = -999;
		g.lastDecisionRow = -999;
	}

	const cx = c + 0.5;
	const cy = r + 0.5;
	if (
		(g.lastDecisionCol !== c || g.lastDecisionRow !== r) &&
		Math.hypot(g.x - cx, g.y - cy) <= Math.max(0.18, spd * dt * 1.1)
	) {
		g.x = cx;
		g.y = cy;
		g.lastDecisionCol = c;
		g.lastDecisionRow = r;
		updateGhostTarget(g, ctx.pac, ctx.blinky, ctx.globalMode, ctx.elroyLevel);
		g.dir = chooseNextGhostDirection(ctx.grid, g, c, r, ctx.rng);
	}

	g.x += DIR_DX[g.dir] * spd * dt;
	g.y += DIR_DY[g.dir] * spd * dt;
	if (g.x < 0) {
		g.x += PACMAN_COLS;
		g.prevX = g.x;
	} else if (g.x >= PACMAN_COLS) {
		g.x -= PACMAN_COLS;
		g.prevX = g.x;
	}
	return false;
}

export function reverseActiveGhosts(
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity]
): void {
	for (let i = 0; i < 4; i += 1) {
		const g = ghosts[i];
		if (g.state === 'NORMAL' || g.state === 'FRIGHT') g.reversePending = true;
	}
}

export function frightenActiveGhosts(
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity]
): void {
	for (let i = 0; i < 4; i += 1) {
		const g = ghosts[i];
		if (g.state === 'NORMAL') {
			g.state = 'FRIGHT';
			g.reversePending = true;
		} else if (g.state === 'FRIGHT') {
			g.reversePending = true;
		}
	}
}

export function evaluateHouseRelease(
	ghosts: readonly [GhostEntity, GhostEntity, GhostEntity, GhostEntity],
	useGlobalCounter: boolean,
	globalDots: number
): { readonly disableGlobal: boolean; readonly clearElroySuspend: boolean } {
	let first: GhostEntity | null = null;
	for (let i = 0; i < 4; i += 1) {
		if (ghosts[i].state === 'HOUSE') {
			first = ghosts[i];
			break;
		}
	}
	if (!first) return { disableGlobal: false, clearElroySuspend: false };
	if (useGlobalCounter) {
		const ready =
			(first.id === 'pinky' && globalDots >= 7) ||
			(first.id === 'inky' && globalDots >= 17) ||
			(first.id === 'clyde' && globalDots >= 32);
		if (!ready) return { disableGlobal: false, clearElroySuspend: false };
		first.state = 'EXITING';
		return {
			disableGlobal: first.id === 'clyde',
			clearElroySuspend: first.id === 'clyde'
		};
	}
	if (first.dotCount >= first.dotLimit) {
		first.state = 'EXITING';
		return { disableGlobal: false, clearElroySuspend: first.id === 'clyde' };
	}
	return { disableGlobal: false, clearElroySuspend: false };
}
