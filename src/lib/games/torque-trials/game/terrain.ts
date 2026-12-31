import type {
	RuntimePlank,
	RuntimeProp,
	RuntimeSeesaw,
	SurfaceType,
	TerrainHit,
	TerrainPoint
} from '#lib/games/torque-trials/game/types.js';

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

/**
 * O(log n) lower-bound lookup returning the largest index i such that terrain[i].x <= x.
 * Safe for vertical gorge walls where consecutive points share the same x coordinate.
 */
export function findTerrainSegmentIndex(terrain: readonly TerrainPoint[], x: number): number {
	const last = terrain.length - 2;
	if (last < 0) return -1;
	if (x <= terrain[0].x) return 0;
	if (x >= terrain[last].x) return last;

	let lo = 0;
	let hi = last;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (terrain[mid].x <= x) lo = mid;
		else hi = mid - 1;
	}
	return lo;
}

/**
 * Zero-allocation O(log n) terrain query against static polyline segments, collapsing
 * bridge planks, hinged seesaw beams, launch ramps, and mud/ice/boost surface patches.
 */
export function querySurfaceAt(
	x: number,
	y: number,
	terrain: readonly TerrainPoint[],
	planks: readonly RuntimePlank[],
	seesaws: readonly RuntimeSeesaw[],
	props: readonly RuntimeProp[],
	out: TerrainHit
): void {
	out.hit = false;
	out.y = 10_000;
	out.nx = 0;
	out.ny = -1;
	out.surface = 'road';
	out.bridgePlankIdx = -1;
	out.seesawIdx = -1;
	out.seesawArm = 0;

	// 1. Static terrain segments via binary search bracket (handles gorge vertical walls)
	if (terrain.length >= 2) {
		const center = findTerrainSegmentIndex(terrain, x);
		const start = Math.max(0, center - 2);
		const end = Math.min(terrain.length - 2, center + 2);
		for (let i = start; i <= end; i += 1) {
			const a = terrain[i];
			const b = terrain[i + 1];
			const dx = b.x - a.x;
			if (dx <= 1e-4) continue;
			if (x < a.x - 1 || x > b.x + 1) continue;
			const t = clamp((x - a.x) / dx, 0, 1);
			const sy = a.y + (b.y - a.y) * t;
			if (sy >= y - 48 && sy < out.y) {
				const dy = b.y - a.y;
				const len = Math.hypot(dx, dy) || 1;
				out.hit = true;
				out.y = sy;
				out.nx = dy / len;
				out.ny = -dx / len;
				out.surface = a.surface ?? 'road';
			}
		}
	}

	// 2. Collapsing timber bridge planks
	for (let i = 0; i < planks.length; i += 1) {
		const p = planks[i];
		if (p.broken || x < p.x1 || x > p.x2) continue;
		const halfW = (p.x2 - p.x1) * 0.5;
		const cx = p.x1 + halfW;
		const sy = p.y + (x - cx) * Math.tan(p.rot);
		if (sy >= y - 42 && sy < out.y) {
			out.hit = true;
			out.y = sy;
			out.nx = Math.sin(p.rot);
			out.ny = -Math.cos(p.rot);
			out.surface = 'wood';
			out.bridgePlankIdx = i;
			out.seesawIdx = -1;
		}
	}

	// 3. Hinged physics seesaws
	for (let i = 0; i < seesaws.length; i += 1) {
		const s = seesaws[i];
		const dx = x - s.pivotX;
		const cos = Math.cos(s.angle);
		const reach = s.halfLength * cos;
		if (Math.abs(dx) > reach) continue;
		const sy = s.pivotY + dx * Math.tan(s.angle) - 8;
		if (sy >= y - 48 && sy < out.y) {
			out.hit = true;
			out.y = sy;
			out.nx = Math.sin(s.angle);
			out.ny = -Math.cos(s.angle);
			out.surface = 'steel';
			out.bridgePlankIdx = -1;
			out.seesawIdx = i;
			out.seesawArm = dx;
		}
	}

	// 4. Launch ramps (inclined steel decks)
	for (let i = 0; i < props.length; i += 1) {
		const pr = props[i];
		if (!pr.active || pr.type !== 'ramp') continue;
		const halfW = 68 * pr.scale;
		const h = 44 * pr.scale;
		if (x < pr.x - halfW || x > pr.x + halfW) continue;
		const t = (x - (pr.x - halfW)) / (halfW * 2);
		const sy = pr.y - t * h;
		if (sy >= y - 40 && sy < out.y) {
			const len = Math.hypot(halfW * 2, h);
			out.hit = true;
			out.y = sy;
			out.nx = -h / len;
			out.ny = -(halfW * 2) / len;
			out.surface = 'steel';
			out.bridgePlankIdx = -1;
			out.seesawIdx = -1;
		}
	}

	// 5. Override surface type when over mud / ice / boost strip near contact height
	if (out.hit) {
		for (let i = 0; i < props.length; i += 1) {
			const pr = props[i];
			if (!pr.active) continue;
			if (pr.type !== 'mud' && pr.type !== 'ice' && pr.type !== 'boost_pad') continue;
			const halfW = (pr.type === 'boost_pad' ? 54 : 110) * pr.scale;
			if (Math.abs(x - pr.x) <= halfW && Math.abs(out.y - pr.y) <= 28) {
				out.surface = pr.type === 'boost_pad' ? 'boost' : pr.type;
			}
		}
	}
}

export function getTerrainFloorY(terrain: readonly TerrainPoint[], x: number): number {
	if (terrain.length === 0) return 420;
	if (terrain.length === 1) return terrain[0].y;
	const center = findTerrainSegmentIndex(terrain, x);
	const start = Math.max(0, center - 1);
	const end = Math.min(terrain.length - 2, center + 1);
	for (let i = start; i <= end; i += 1) {
		const a = terrain[i];
		const b = terrain[i + 1];
		const dx = b.x - a.x;
		if (dx <= 1e-4) continue;
		if (x >= a.x && x <= b.x) {
			return a.y + ((x - a.x) / dx) * (b.y - a.y);
		}
	}
	return terrain[terrain.length - 1].y;
}

export function surfaceColorHex(surface: SurfaceType, night: boolean): string {
	if (surface === 'wood') return '#9c6b3b';
	if (surface === 'steel') return night ? '#607387' : '#536578';
	if (surface === 'mud') return '#5c3f2e';
	if (surface === 'ice') return '#7caae0';
	if (surface === 'boost') return '#d4ab4e';
	return night ? '#a95826' : '#8a461c';
}
