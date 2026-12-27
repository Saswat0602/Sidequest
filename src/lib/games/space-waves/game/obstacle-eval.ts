import type { ObstacleDef } from '#lib/games/space-waves/game/types.js';

export interface EvalPos {
	x: number;
	y: number;
}

export interface SpatialObstacle {
	readonly def: ObstacleDef;
	readonly minX: number;
	readonly maxX: number;
	collected: boolean;
}

/** Pure time-based position evaluation into scratch `out` (zero allocations). */
export function evalObstaclePos(obs: ObstacleDef, elapsedLevelTime: number, out: EvalPos): void {
	const m = obs.motion;
	if (!m) {
		out.x = obs.x;
		out.y = obs.y;
		return;
	}

	const theta = 2 * Math.PI * m.freqHz * elapsedLevelTime + m.phase;
	if (m.kind === 'linear') {
		const offset = (m.amp ?? 0) * Math.sin(theta);
		out.x = m.axis === 'x' ? obs.x + offset : obs.x;
		out.y = m.axis === 'y' ? obs.y + offset : obs.y;
		return;
	}

	const rad = m.orbitRadius ?? 0;
	out.x = obs.x + rad * Math.cos(theta);
	out.y = obs.y + rad * Math.sin(theta);
}

/** Pre-computes worst-case horizontal bounds for O(active) 1D broad-phase sweeping. */
export function buildSpatialIndex(obstacles: readonly ObstacleDef[]): SpatialObstacle[] {
	const list: SpatialObstacle[] = new Array<SpatialObstacle>(obstacles.length);

	for (let i = 0; i < obstacles.length; i += 1) {
		const o = obstacles[i];
		let minX: number;
		let maxX: number;

		if (
			o.type === 'saw' ||
			o.type === 'movingSaw' ||
			o.type === 'orbMine' ||
			o.type === 'diamond' ||
			o.type === 'starCoin'
		) {
			const r = o.r ?? 0.5;
			const reach =
				o.motion?.kind === 'orbit'
					? (o.motion.orbitRadius ?? 0)
					: o.motion?.kind === 'linear' && o.motion.axis === 'x'
						? Math.abs(o.motion.amp ?? 0)
						: 0;
			minX = o.x - r - reach;
			maxX = o.x + r + reach;
		} else if (o.type === 'spikeStrip') {
			const count = Math.max(1, Math.floor(o.count ?? 3));
			const isVert = o.orientation === 'left' || o.orientation === 'right';
			const w = o.w ?? (isVert ? 0.85 : count * 0.72);
			minX = o.x;
			maxX = o.x + w;
		} else {
			const w = o.w ?? 1;
			minX = o.x;
			maxX = o.x + w;
		}

		list[i] = { def: o, minX, maxX, collected: false };
	}

	list.sort((a, b) => a.minX - b.minX);
	return list;
}
