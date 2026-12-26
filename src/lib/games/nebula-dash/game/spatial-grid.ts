import { ENEMY_CAP } from '#lib/games/nebula-dash/game/pools.js';
import {
	NEBULA_WORLD_H,
	NEBULA_WORLD_W,
	type EnemySlot
} from '#lib/games/nebula-dash/game/types.js';

export const GRID_COLS = 8;
export const GRID_ROWS = 10;
const CELL_W = NEBULA_WORLD_W / GRID_COLS;
const CELL_H = NEBULA_WORLD_H / GRID_ROWS;
const CELL_COUNT = GRID_COLS * GRID_ROWS;
const MAX_NODES = ENEMY_CAP * 16;

function clampCell(v: number, max: number): number {
	return v < 0 ? 0 : v >= max ? max - 1 : v;
}

/**
 * Zero-allocation coarse spatial grid using flat Int32Array linked-list nodes.
 * Each active enemy is indexed into every cell overlapped by its circle bounding box.
 */
export class EnemySpatialGrid {
	private readonly heads = new Int32Array(CELL_COUNT);
	private readonly nodeEnemy = new Int32Array(MAX_NODES);
	private readonly nodeNext = new Int32Array(MAX_NODES);
	private nodeCount = 0;

	constructor() {
		this.heads.fill(-1);
	}

	rebuild(enemies: readonly EnemySlot[]): void {
		this.heads.fill(-1);
		this.nodeCount = 0;
		for (let i = 0; i < enemies.length; i += 1) {
			const e = enemies[i];
			if (!e.active || e.pendingKill) continue;
			if (
				e.isBoss &&
				(e.bossState === 'ENTERING' ||
					e.bossState === 'PHASE_TRANSITION' ||
					e.bossState === 'DEFEATING' ||
					e.bossState === 'DEFEATED' ||
					e.y < e.targetY)
			) {
				continue;
			}
			const minCx = clampCell(Math.floor((e.x - e.radius) / CELL_W), GRID_COLS);
			const maxCx = clampCell(Math.floor((e.x + e.radius) / CELL_W), GRID_COLS);
			const minCy = clampCell(Math.floor((e.y - e.radius) / CELL_H), GRID_ROWS);
			const maxCy = clampCell(Math.floor((e.y + e.radius) / CELL_H), GRID_ROWS);
			for (let cy = minCy; cy <= maxCy; cy += 1) {
				const rowOffset = cy * GRID_COLS;
				for (let cx = minCx; cx <= maxCx; cx += 1) {
					if (this.nodeCount >= MAX_NODES) return;
					const cell = rowOffset + cx;
					const nodeIdx = this.nodeCount++;
					this.nodeEnemy[nodeIdx] = i;
					this.nodeNext[nodeIdx] = this.heads[cell];
					this.heads[cell] = nodeIdx;
				}
			}
		}
	}

	queryCircle(
		x: number,
		y: number,
		radius: number,
		visitor: (enemyIndex: number) => boolean
	): void {
		const minCx = clampCell(Math.floor((x - radius) / CELL_W), GRID_COLS);
		const maxCx = clampCell(Math.floor((x + radius) / CELL_W), GRID_COLS);
		const minCy = clampCell(Math.floor((y - radius) / CELL_H), GRID_ROWS);
		const maxCy = clampCell(Math.floor((y + radius) / CELL_H), GRID_ROWS);
		for (let cy = minCy; cy <= maxCy; cy += 1) {
			const rowOffset = cy * GRID_COLS;
			for (let cx = minCx; cx <= maxCx; cx += 1) {
				let node = this.heads[rowOffset + cx];
				while (node !== -1) {
					const stop = visitor(this.nodeEnemy[node]);
					if (stop) return;
					node = this.nodeNext[node];
				}
			}
		}
	}
}
