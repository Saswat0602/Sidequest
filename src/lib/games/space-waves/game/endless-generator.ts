import { BLOCKS_PER_METER, WAVE_SLOPE } from '#lib/games/space-waves/game/constants.js';
import type { EndlessChunkDef, ObstacleDef } from '#lib/games/space-waves/game/types.js';

export const REACHABILITY_SAFE_FACTOR = 0.75;
export const ENDLESS_GAP_MIN_BLOCKS = 4.0;
export const ENDLESS_GAP_MAX_BLOCKS = 6.0;
export const ENDLESS_DESPAWN_MARGIN = 4.0;
export const ENDLESS_BUFFER_AHEAD = 3;

export interface ActiveEndlessChunk {
	readonly chunk: EndlessChunkDef;
	readonly worldStartX: number;
	readonly worldEndX: number;
	readonly obstacles: readonly ObstacleDef[];
}

export function isReachableTransition(
	prev: EndlessChunkDef,
	next: EndlessChunkDef,
	gapBlocks: number,
	slopeK: number = WAVE_SLOPE.normal
): boolean {
	return Math.abs(next.yEntry - prev.yExit) <= REACHABILITY_SAFE_FACTOR * slopeK * gapBlocks;
}

export function selectTierForMeters(meters: number, roll01: number): 1 | 2 | 3 | 4 {
	if (meters < 150) return roll01 < 0.85 ? 1 : 2;
	if (meters < 350) {
		if (roll01 < 0.2) return 1;
		if (roll01 < 0.8) return 2;
		return 3;
	}
	if (meters < 600) {
		if (roll01 < 0.35) return 2;
		if (roll01 < 0.85) return 3;
		return 4;
	}
	if (roll01 < 0.2) return 2;
	if (roll01 < 0.65) return 3;
	return 4;
}

/** Pure seeded PRNG (xorshift32) for deterministic Endless runs & Vitest checks. */
function nextRand(state: { seed: number }): number {
	let s = state.seed;
	s ^= s << 13;
	s ^= s >>> 17;
	s ^= s << 5;
	state.seed = s >>> 0;
	return (state.seed & 0xfffffff) / 0x10000000;
}

function offsetObstacles(chunk: EndlessChunkDef, startX: number): ObstacleDef[] {
	const out: ObstacleDef[] = new Array<ObstacleDef>(chunk.obstacles.length);
	for (let i = 0; i < chunk.obstacles.length; i += 1) {
		const o = chunk.obstacles[i];
		out[i] = {
			...o,
			id: `${chunk.id}@${Math.round(startX)}_${o.id}`,
			x: o.x + startX
		};
	}
	return out;
}

/**
 * Pure Endless chunk stitcher obeying the Reachability Cone invariant.
 * Keeps a rolling buffer of active chunks and despawns chunks behind `cameraLeftX - 4.0`.
 */
export class EndlessGenerator {
	private readonly catalog: readonly EndlessChunkDef[];
	private readonly rng = { seed: 0x2468ace1 };
	private readonly active: ActiveEndlessChunk[] = [];
	private cursorX = 14;
	private lastChunk: EndlessChunkDef | null = null;

	constructor(catalog: readonly EndlessChunkDef[], seed = 0x2468ace1) {
		this.catalog = catalog;
		this.rng.seed = seed >>> 0 || 1;
	}

	public reset(seed = 0x2468ace1, startX = 14): void {
		this.rng.seed = seed >>> 0 || 1;
		this.active.length = 0;
		this.cursorX = startX;
		this.lastChunk = null;
	}

	public getActive(): readonly ActiveEndlessChunk[] {
		return this.active;
	}

	public getCursorX(): number {
		return this.cursorX;
	}

	public pickNextChunk(
		meters: number,
		gapBlocks: number,
		slopeK = WAVE_SLOPE.normal
	): EndlessChunkDef {
		const targetTier = selectTierForMeters(meters, nextRand(this.rng));
		let pool = this.catalog.filter(
			(c) =>
				c.tier === targetTier &&
				(this.lastChunk === null || isReachableTransition(this.lastChunk, c, gapBlocks, slopeK))
		);
		if (pool.length === 0) {
			pool = this.catalog.filter(
				(c) =>
					this.lastChunk === null || isReachableTransition(this.lastChunk, c, gapBlocks, slopeK)
			);
		}
		if (pool.length === 0) return this.catalog[0];
		const idx = Math.floor(nextRand(this.rng) * pool.length);
		return pool[idx];
	}

	/** Advances buffer ahead of player and prunes chunks strictly behind `cameraLeftX - 4.0`. */
	public update(cameraLeftX: number, slopeK = WAVE_SLOPE.normal): boolean {
		let changed = false;
		const cullX = cameraLeftX - ENDLESS_DESPAWN_MARGIN;
		while (this.active.length > 0 && this.active[0].worldEndX < cullX) {
			this.active.shift();
			changed = true;
		}
		while (this.active.length < ENDLESS_BUFFER_AHEAD) {
			const gap =
				this.lastChunk === null
					? 0
					: ENDLESS_GAP_MIN_BLOCKS +
						nextRand(this.rng) * (ENDLESS_GAP_MAX_BLOCKS - ENDLESS_GAP_MIN_BLOCKS);
			const meters = Math.max(0, Math.floor(this.cursorX / BLOCKS_PER_METER));
			const chunk = this.pickNextChunk(meters, Math.max(gap, ENDLESS_GAP_MIN_BLOCKS), slopeK);
			const worldStartX = this.cursorX + gap;
			const worldEndX = worldStartX + chunk.widthBlocks;
			this.active.push({
				chunk,
				worldStartX,
				worldEndX,
				obstacles: offsetObstacles(chunk, worldStartX)
			});
			this.cursorX = worldEndX;
			this.lastChunk = chunk;
			changed = true;
		}
		return changed;
	}
}
