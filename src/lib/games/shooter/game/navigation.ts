import { SHOOTER_WALL_THICKNESS } from '#lib/games/shooter/game/arenas.js';
import type { InternalEnemy } from '#lib/games/shooter/game/pools.js';
import type { ShooterArenaDef } from '#lib/games/shooter/game/types.js';
import { MAX_ENEMIES } from '#lib/games/shooter/game/weapons.js';

export const NAV_CELL_SIZE = 40;
export const NAV_CLEARANCE = 15;
const SEP_CELL_SIZE = 80;
const UNREACHABLE = -1;
const FLOW_UPDATE_TICKS = 4; // 15 Hz at 60 Hz simulation

const CARD_DX = [1, -1, 0, 0] as const;
const CARD_DY = [0, 0, 1, -1] as const;
const GRAD_DX = [1, -1, 0, 0, 1, -1, 1, -1] as const;
const GRAD_DY = [0, 0, 1, -1, 1, 1, -1, -1] as const;

export interface FlowDirOut {
	x: number;
	y: number;
}

/**
 * Zero-allocation pre-baked arena flow-field navigator (BFS at 15 Hz) and
 * coarse spatial-hash enemy separation solver. Pure TS, safe in Node/Vitest.
 */
export class ArenaNavigationGrid {
	private cols = 0;
	private rows = 0;
	private cellCount = 0;
	private arenaId = '';
	private blocked = new Uint8Array(0);
	private dist = new Int16Array(0);
	private dirX = new Float32Array(0);
	private dirY = new Float32Array(0);
	private queue = new Int16Array(0);
	private lastTargetCell = -1;
	private ticksSinceUpdate = FLOW_UPDATE_TICKS;

	private sepCols = 0;
	private sepRows = 0;
	private sepHead = new Int16Array(0);
	private readonly sepNext = new Int16Array(MAX_ENEMIES);

	configure(arena: ShooterArenaDef): void {
		const nextCols = Math.ceil(arena.width / NAV_CELL_SIZE);
		const nextRows = Math.ceil(arena.height / NAV_CELL_SIZE);
		const nextCount = nextCols * nextRows;
		if (nextCount !== this.cellCount) {
			this.blocked = new Uint8Array(nextCount);
			this.dist = new Int16Array(nextCount);
			this.dirX = new Float32Array(nextCount);
			this.dirY = new Float32Array(nextCount);
			this.queue = new Int16Array(nextCount);
		}
		this.cols = nextCols;
		this.rows = nextRows;
		this.cellCount = nextCount;
		this.arenaId = arena.id;

		const nextSepCols = Math.ceil(arena.width / SEP_CELL_SIZE);
		const nextSepRows = Math.ceil(arena.height / SEP_CELL_SIZE);
		const sepCount = nextSepCols * nextSepRows;
		if (sepCount !== this.sepHead.length) this.sepHead = new Int16Array(sepCount);
		this.sepCols = nextSepCols;
		this.sepRows = nextSepRows;

		this.bakeBlockedCells(arena);
		this.lastTargetCell = -1;
		this.ticksSinceUpdate = FLOW_UPDATE_TICKS;
	}

	getArenaId(): string {
		return this.arenaId;
	}

	isWorldPointBlocked(x: number, y: number): boolean {
		return this.blocked[this.toRow(y) * this.cols + this.toCol(x)] === 1;
	}

	updateTarget(targetX: number, targetY: number, force = false): void {
		if (this.cellCount === 0) return;
		this.ticksSinceUpdate += 1;
		const cell = this.findNearestWalkableCell(this.toCol(targetX), this.toRow(targetY));
		if (cell < 0) return;
		if (!force && (cell === this.lastTargetCell || this.ticksSinceUpdate < FLOW_UPDATE_TICKS)) {
			return;
		}
		this.lastTargetCell = cell;
		this.ticksSinceUpdate = 0;
		this.recomputeBfs(cell);
		this.computeFlowVectors();
	}

	sampleFlowDir(x: number, y: number, targetX: number, targetY: number, out: FlowDirOut): void {
		if (this.cellCount === 0) {
			this.writeDirect(x, y, targetX, targetY, out);
			return;
		}
		const c = this.toCol(x);
		const r = this.toRow(y);
		let idx = r * this.cols + c;
		if (this.blocked[idx] === 1 || this.dist[idx] === UNREACHABLE) {
			idx = this.findNearestWalkableCell(c, r);
		}
		if (idx < 0 || this.dist[idx] <= 0) {
			this.writeDirect(x, y, targetX, targetY, out);
			return;
		}
		const fx = this.dirX[idx];
		const fy = this.dirY[idx];
		if (fx === 0 && fy === 0) {
			this.writeDirect(x, y, targetX, targetY, out);
			return;
		}
		out.x = fx;
		out.y = fy;
	}

	/** Softly separates active enemies using a zero-GC spatial hash so hordes form arcs. */
	computeSeparationForIndex(
		enemies: readonly InternalEnemy[],
		index: number,
		out: FlowDirOut
	): void {
		out.x = 0;
		out.y = 0;
		const self = enemies[index];
		if (!self || !self.active || this.sepCols === 0) return;

		const sc = this.clampSepCol(self.x);
		const sr = this.clampSepRow(self.y);
		const minR = Math.max(0, sr - 1);
		const maxR = Math.min(this.sepRows - 1, sr + 1);
		const minC = Math.max(0, sc - 1);
		const maxC = Math.min(this.sepCols - 1, sc + 1);

		for (let r = minR; r <= maxR; r++) {
			const rowOffset = r * this.sepCols;
			for (let c = minC; c <= maxC; c++) {
				this.accumulateBucketPush(enemies, index, self, this.sepHead[rowOffset + c], out);
			}
		}

		const mag = Math.hypot(out.x, out.y);
		if (mag > 1) {
			out.x /= mag;
			out.y /= mag;
		}
	}

	rebuildSeparationBuckets(enemies: readonly InternalEnemy[]): void {
		if (this.sepHead.length === 0) return;
		this.sepHead.fill(-1);
		for (let i = 0; i < MAX_ENEMIES; i++) {
			const e = enemies[i];
			if (!e || !e.active || e.spawnTimer > 0) {
				this.sepNext[i] = -1;
				continue;
			}
			const bucket = this.clampSepRow(e.y) * this.sepCols + this.clampSepCol(e.x);
			this.sepNext[i] = this.sepHead[bucket];
			this.sepHead[bucket] = i;
		}
	}

	private accumulateBucketPush(
		enemies: readonly InternalEnemy[],
		index: number,
		self: InternalEnemy,
		head: number,
		out: FlowDirOut
	): void {
		let otherIdx = head;
		while (otherIdx !== -1) {
			if (otherIdx !== index) this.addPairPush(self, index, enemies[otherIdx], otherIdx, out);
			otherIdx = this.sepNext[otherIdx];
		}
	}

	private addPairPush(
		self: InternalEnemy,
		index: number,
		other: InternalEnemy,
		otherIdx: number,
		out: FlowDirOut
	): void {
		const dx = self.x - other.x;
		const dy = self.y - other.y;
		const desired = self.radius + other.radius + 6;
		const distSq = dx * dx + dy * dy;
		if (distSq >= desired * desired) return;
		if (distSq > 0.001) {
			const dist = Math.sqrt(distSq);
			const weight = (desired - dist) / desired;
			out.x += (dx / dist) * weight;
			out.y += (dy / dist) * weight;
			return;
		}
		const angle = ((index * 13 + otherIdx * 7) % 12) * ((Math.PI * 2) / 12);
		out.x += Math.cos(angle);
		out.y += Math.sin(angle);
	}

	private bakeBlockedCells(arena: ShooterArenaDef): void {
		const wallPad = SHOOTER_WALL_THICKNESS + 10;
		for (let r = 0; r < this.rows; r++) {
			const cy = (r + 0.5) * NAV_CELL_SIZE;
			for (let c = 0; c < this.cols; c++) {
				const cx = (c + 0.5) * NAV_CELL_SIZE;
				const edge =
					cx < wallPad || cx > arena.width - wallPad || cy < wallPad || cy > arena.height - wallPad;
				this.blocked[r * this.cols + c] = edge || this.pointHitsCover(cx, cy, arena) ? 1 : 0;
			}
		}
	}

	private pointHitsCover(cx: number, cy: number, arena: ShooterArenaDef): boolean {
		for (let k = 0; k < arena.covers.length; k++) {
			const rect = arena.covers[k];
			if (
				cx >= rect.x - NAV_CLEARANCE &&
				cx <= rect.x + rect.w + NAV_CLEARANCE &&
				cy >= rect.y - NAV_CLEARANCE &&
				cy <= rect.y + rect.h + NAV_CLEARANCE
			) {
				return true;
			}
		}
		return false;
	}

	private recomputeBfs(targetCell: number): void {
		this.dist.fill(UNREACHABLE);
		let head = 0;
		let tail = 0;
		this.dist[targetCell] = 0;
		this.queue[tail++] = targetCell;

		while (head < tail) {
			const curr = this.queue[head++];
			const nextDist = this.dist[curr] + 1;
			const cr = Math.floor(curr / this.cols);
			const cc = curr - cr * this.cols;
			for (let d = 0; d < 4; d++) {
				const nc = cc + CARD_DX[d];
				const nr = cr + CARD_DY[d];
				if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
				const nIdx = nr * this.cols + nc;
				if (this.blocked[nIdx] === 1 || this.dist[nIdx] !== UNREACHABLE) continue;
				this.dist[nIdx] = nextDist;
				this.queue[tail++] = nIdx;
			}
		}
	}

	private computeFlowVectors(): void {
		for (let r = 0; r < this.rows; r++) {
			for (let c = 0; c < this.cols; c++) {
				this.writeCellFlowVector(c, r);
			}
		}
	}

	private writeCellFlowVector(c: number, r: number): void {
		const idx = r * this.cols + c;
		const selfDist = this.dist[idx];
		if (selfDist <= 0 || this.blocked[idx] === 1) {
			this.dirX[idx] = 0;
			this.dirY[idx] = 0;
			return;
		}
		let bestDist = selfDist;
		let bestDx = 0;
		let bestDy = 0;
		for (let d = 0; d < 8; d++) {
			const ox = GRAD_DX[d];
			const oy = GRAD_DY[d];
			const nc = c + ox;
			const nr = r + oy;
			if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
			const nIdx = nr * this.cols + nc;
			if (this.blocked[nIdx] === 1 || this.dist[nIdx] === UNREACHABLE) continue;
			if (
				ox !== 0 &&
				oy !== 0 &&
				(this.blocked[r * this.cols + nc] === 1 || this.blocked[nr * this.cols + c] === 1)
			) {
				continue;
			}
			if (this.dist[nIdx] < bestDist) {
				bestDist = this.dist[nIdx];
				bestDx = ox;
				bestDy = oy;
			}
		}
		const len = Math.hypot(bestDx, bestDy);
		this.dirX[idx] = len > 0 ? bestDx / len : 0;
		this.dirY[idx] = len > 0 ? bestDy / len : 0;
	}

	private findNearestWalkableCell(col: number, row: number): number {
		const clampedIdx = row * this.cols + col;
		if (this.blocked[clampedIdx] === 0) return clampedIdx;
		for (let radius = 1; radius <= 4; radius++) {
			const found = this.searchWalkableRing(col, row, radius);
			if (found >= 0) return found;
		}
		return -1;
	}

	private searchWalkableRing(col: number, row: number, radius: number): number {
		let best = -1;
		let bestSq = Infinity;
		for (let dr = -radius; dr <= radius; dr++) {
			for (let dc = -radius; dc <= radius; dc++) {
				const nc = col + dc;
				const nr = row + dr;
				if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
				const idx = nr * this.cols + nc;
				const dSq = dc * dc + dr * dr;
				if (this.blocked[idx] === 0 && dSq < bestSq) {
					bestSq = dSq;
					best = idx;
				}
			}
		}
		return best;
	}

	private clampSepCol(x: number): number {
		return Math.max(0, Math.min(this.sepCols - 1, Math.floor(x / SEP_CELL_SIZE)));
	}

	private clampSepRow(y: number): number {
		return Math.max(0, Math.min(this.sepRows - 1, Math.floor(y / SEP_CELL_SIZE)));
	}

	private toCol(x: number): number {
		return Math.max(0, Math.min(this.cols - 1, Math.floor(x / NAV_CELL_SIZE)));
	}

	private toRow(y: number): number {
		return Math.max(0, Math.min(this.rows - 1, Math.floor(y / NAV_CELL_SIZE)));
	}

	private writeDirect(x: number, y: number, tx: number, ty: number, out: FlowDirOut): void {
		const dx = tx - x;
		const dy = ty - y;
		const d = Math.hypot(dx, dy) || 1;
		out.x = dx / d;
		out.y = dy / d;
	}
}
