import {
	CORNER_BEVEL_TOLERANCE,
	FATAL_CORE_RADIUS,
	SAW_HIT_RADIUS_RATIO,
	SLIDE_HALO_RADIUS,
	SPIKE_BASE_OFFSET_RATIO,
	SPIKE_HEIGHT_RATIO,
	SPIKE_WIDTH_RATIO,
	SQRT2_INV
} from '#lib/games/space-waves/game/constants.js';
import type { ObstacleDef } from '#lib/games/space-waves/game/types.js';

export interface SlideResult {
	clampedY: number;
	didSlide: boolean;
	slideAngleRad: number;
}

/** Squared distance from point (px, py) to segment (ax, ay) -> (bx, by). */
export function distSqPointToSegment(
	px: number,
	py: number,
	ax: number,
	ay: number,
	bx: number,
	by: number
): number {
	const abx = bx - ax;
	const aby = by - ay;
	const lenSq = abx * abx + aby * aby;
	if (lenSq <= 1e-12) {
		const dx = px - ax;
		const dy = py - ay;
		return dx * dx + dy * dy;
	}
	let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
	if (t < 0) t = 0;
	else if (t > 1) t = 1;
	const dx = px - (ax + t * abx);
	const dy = py - (ay + t * aby);
	return dx * dx + dy * dy;
}

/** Squared distance from point (px, py) to axis-aligned box [minX, maxX] x [minY, maxY]. */
export function distSqPointToAABB(
	px: number,
	py: number,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number
): number {
	const cx = px < minX ? minX : px > maxX ? maxX : px;
	const cy = py < minY ? minY : py > maxY ? maxY : py;
	const dx = px - cx;
	const dy = py - cy;
	return dx * dx + dy * dy;
}

/** Slab test returning entry parameter t in [0, 1] if segment hits AABB, else -1. */
export function segmentSlabAABB(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number
): number {
	const dx = bx - ax;
	const dy = by - ay;
	let tMin = 0;
	let tMax = 1;

	if (Math.abs(dx) < 1e-9) {
		if (ax < minX || ax > maxX) return -1;
	} else {
		const inv = 1 / dx;
		let t1 = (minX - ax) * inv;
		let t2 = (maxX - ax) * inv;
		if (t1 > t2) {
			const tmp = t1;
			t1 = t2;
			t2 = tmp;
		}
		if (t1 > tMin) tMin = t1;
		if (t2 < tMax) tMax = t2;
		if (tMin > tMax) return -1;
	}

	if (Math.abs(dy) < 1e-9) {
		if (ay < minY || ay > maxY) return -1;
	} else {
		const inv = 1 / dy;
		let t1 = (minY - ay) * inv;
		let t2 = (maxY - ay) * inv;
		if (t1 > t2) {
			const tmp = t1;
			t1 = t2;
			t2 = tmp;
		}
		if (t1 > tMin) tMin = t1;
		if (t2 < tMax) tMax = t2;
		if (tMin > tMax) return -1;
	}

	return tMin;
}

/** Swept circle (radius r) vs AABB with accurate rounded corners. */
export function sweptCircleHitsAABB(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	r: number,
	minX: number,
	minY: number,
	maxX: number,
	maxY: number
): boolean {
	const t = segmentSlabAABB(ax, ay, bx, by, minX - r, minY - r, maxX + r, maxY + r);
	if (t < 0) return false;
	const rSq = r * r;
	if (distSqPointToAABB(bx, by, minX, minY, maxX, maxY) <= rSq) return true;
	const px = ax + (bx - ax) * t;
	const py = ay + (by - ay) * t;
	if (distSqPointToAABB(px, py, minX, minY, maxX, maxY) <= rSq) return true;
	return distSqPointToAABB((ax + bx) * 0.5, (ay + by) * 0.5, minX, minY, maxX, maxY) <= rSq;
}

/** Forgiving spike inset AABB check anchored 10% above base so tip grazes feel fair. */
export function sweptCircleHitsSpike(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	obs: ObstacleDef
): boolean {
	const w = obs.w ?? (obs.type === 'miniSpike' ? 0.5 : 1.0);
	const h = obs.h ?? (obs.type === 'miniSpike' ? 0.5 : 1.0);
	const orient = obs.orientation ?? 'up';

	const insetW = w * SPIKE_WIDTH_RATIO;
	const insetH = h * SPIKE_HEIGHT_RATIO;
	const baseOff = h * SPIKE_BASE_OFFSET_RATIO;

	let minX: number;
	let maxX: number;
	let minY: number;
	let maxY: number;

	if (orient === 'up') {
		minX = obs.x + (w - insetW) * 0.5;
		maxX = minX + insetW;
		minY = obs.y + baseOff;
		maxY = minY + insetH;
	} else if (orient === 'down') {
		minX = obs.x + (w - insetW) * 0.5;
		maxX = minX + insetW;
		maxY = obs.y + h - baseOff;
		minY = maxY - insetH;
	} else if (orient === 'right') {
		minX = obs.x + w * SPIKE_BASE_OFFSET_RATIO;
		maxX = minX + w * SPIKE_HEIGHT_RATIO;
		minY = obs.y + (h - h * SPIKE_WIDTH_RATIO) * 0.5;
		maxY = minY + h * SPIKE_WIDTH_RATIO;
	} else {
		maxX = obs.x + w - w * SPIKE_BASE_OFFSET_RATIO;
		minX = maxX - w * SPIKE_HEIGHT_RATIO;
		minY = obs.y + (h - h * SPIKE_WIDTH_RATIO) * 0.5;
		maxY = minY + h * SPIKE_WIDTH_RATIO;
	}

	return sweptCircleHitsAABB(ax, ay, bx, by, FATAL_CORE_RADIUS, minX, minY, maxX, maxY);
}

/**
 * Flush multi-tooth spikeStrip check: evaluates each tooth independently using the same
 * forgiving inset ratio as single spikes so razor tip grazes stay fair (zero allocations).
 */
export function sweptCircleHitsSpikeStrip(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	obs: ObstacleDef
): boolean {
	const count = Math.max(1, Math.floor(obs.count ?? 3));
	const orient = obs.orientation ?? 'up';
	const isVert = orient === 'left' || orient === 'right';
	const totalW = obs.w ?? (isVert ? 0.85 : count * 0.72);
	const totalH = obs.h ?? (isVert ? count * 0.72 : 0.85);
	const toothSpan = isVert ? totalH / count : totalW / count;
	const insetSpan = toothSpan * SPIKE_WIDTH_RATIO;

	for (let i = 0; i < count; i += 1) {
		let minX: number;
		let maxX: number;
		let minY: number;
		let maxY: number;

		if (orient === 'up') {
			const baseX = obs.x + i * toothSpan;
			minX = baseX + (toothSpan - insetSpan) * 0.5;
			maxX = minX + insetSpan;
			minY = obs.y + totalH * SPIKE_BASE_OFFSET_RATIO;
			maxY = minY + totalH * SPIKE_HEIGHT_RATIO;
		} else if (orient === 'down') {
			const baseX = obs.x + i * toothSpan;
			minX = baseX + (toothSpan - insetSpan) * 0.5;
			maxX = minX + insetSpan;
			maxY = obs.y + totalH - totalH * SPIKE_BASE_OFFSET_RATIO;
			minY = maxY - totalH * SPIKE_HEIGHT_RATIO;
		} else if (orient === 'right') {
			const baseY = obs.y + i * toothSpan;
			minX = obs.x + totalW * SPIKE_BASE_OFFSET_RATIO;
			maxX = minX + totalW * SPIKE_HEIGHT_RATIO;
			minY = baseY + (toothSpan - insetSpan) * 0.5;
			maxY = minY + insetSpan;
		} else {
			const baseY = obs.y + i * toothSpan;
			maxX = obs.x + totalW - totalW * SPIKE_BASE_OFFSET_RATIO;
			minX = maxX - totalW * SPIKE_HEIGHT_RATIO;
			minY = baseY + (toothSpan - insetSpan) * 0.5;
			maxY = minY + insetSpan;
		}

		if (sweptCircleHitsAABB(ax, ay, bx, by, FATAL_CORE_RADIUS, minX, minY, maxX, maxY)) {
			return true;
		}
	}
	return false;
}

/** Forgiving saw circle check (zero Math.sqrt). */
export function sweptCircleHitsSaw(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	cx: number,
	cy: number,
	visualRadius: number
): boolean {
	const combined = FATAL_CORE_RADIUS + visualRadius * SAW_HIT_RADIUS_RATIO;
	return distSqPointToSegment(cx, cy, ax, ay, bx, by) <= combined * combined;
}

/** Pass 1 for solid blocks: safe flat sliding + corner-bevel lip forgiveness. */
export function trySlideOnBlock(
	prevY: number,
	currX: number,
	currY: number,
	wasSliding: boolean,
	isHolding: boolean,
	obs: ObstacleDef,
	out: SlideResult
): boolean {
	const minX = obs.x;
	const maxX = obs.x + (obs.w ?? 1);
	const minY = obs.y;
	const maxY = obs.y + (obs.h ?? 1);

	if (currX + FATAL_CORE_RADIUS < minX || currX - FATAL_CORE_RADIUS > maxX) return false;

	if (!isHolding) {
		const coreBottom = currY - FATAL_CORE_RADIUS;
		const haloBottom = currY - SLIDE_HALO_RADIUS;
		const lipPenetration = maxY - coreBottom;
		const fromAbove = prevY - FATAL_CORE_RADIUS >= maxY - CORNER_BEVEL_TOLERANCE;
		const bevelOk = wasSliding && lipPenetration >= 0 && lipPenetration <= CORNER_BEVEL_TOLERANCE;
		if (haloBottom <= maxY && (fromAbove || bevelOk) && prevY >= maxY - 0.1) {
			out.clampedY = maxY + SLIDE_HALO_RADIUS;
			out.didSlide = true;
			out.slideAngleRad = 0;
			return true;
		}
	} else {
		const coreTop = currY + FATAL_CORE_RADIUS;
		const haloTop = currY + SLIDE_HALO_RADIUS;
		const lipPenetration = coreTop - minY;
		const fromBelow = prevY + FATAL_CORE_RADIUS <= minY + CORNER_BEVEL_TOLERANCE;
		const bevelOk = wasSliding && lipPenetration >= 0 && lipPenetration <= CORNER_BEVEL_TOLERANCE;
		if (haloTop >= minY && (fromBelow || bevelOk) && prevY <= minY + 0.1) {
			out.clampedY = minY - SLIDE_HALO_RADIUS;
			out.didSlide = true;
			out.slideAngleRad = 0;
			return true;
		}
	}
	return false;
}

export interface SlopeTriangle {
	readonly ax: number;
	readonly ay: number;
	readonly bx: number;
	readonly by: number;
	readonly cx: number;
	readonly cy: number;
}

/**
 * Single source of truth for 45° slope triangle vertices in Y-up world coordinates
 * (used identically by physics collision and PixiJS rendering so hitboxes never drift).
 */
export function getSlope45WorldVertices(obs: ObstacleDef): SlopeTriangle {
	const x0 = obs.x;
	const y0 = obs.y;
	const x1 = x0 + (obs.w ?? 1);
	const y1 = y0 + (obs.h ?? 1);
	switch (obs.orientation ?? 'bl') {
		case 'tr':
			return { ax: x0, ay: y1, bx: x1, by: y1, cx: x1, cy: y0 };
		case 'bl':
			return { ax: x0, ay: y1, bx: x0, by: y0, cx: x1, cy: y0 };
		case 'br':
			return { ax: x0, ay: y1, bx: x1, by: y1, cx: x0, cy: y0 };
		default: // 'tl' — bottom-right ramp rising left-to-right (open air on top-left)
			return { ax: x1, ay: y1, bx: x1, by: y0, cx: x0, cy: y0 };
	}
}

function pointInTriangle(px: number, py: number, t: SlopeTriangle): boolean {
	const d1 = (px - t.bx) * (t.ay - t.by) - (t.ax - t.bx) * (py - t.by);
	const d2 = (px - t.cx) * (t.by - t.cy) - (t.bx - t.cx) * (py - t.cy);
	const d3 = (px - t.ax) * (t.cy - t.ay) - (t.cx - t.ax) * (py - t.ay);
	const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
	const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
	return !(hasNeg && hasPos);
}

function circleHitsTriangle(px: number, py: number, rSq: number, t: SlopeTriangle): boolean {
	if (pointInTriangle(px, py, t)) return true;
	if (distSqPointToSegment(px, py, t.ax, t.ay, t.bx, t.by) <= rSq) return true;
	if (distSqPointToSegment(px, py, t.bx, t.by, t.cx, t.cy) <= rSq) return true;
	return distSqPointToSegment(px, py, t.cx, t.cy, t.ax, t.ay) <= rSq;
}

/**
 * Resolves a 45° right-triangle slope ('bl' | 'br' | 'tl' | 'tr').
 * Returns: 0 = no hit, 1 = safe slide (out populated), 2 = fatal crash.
 */
export function resolveSlope45(
	prevX: number,
	prevY: number,
	currX: number,
	currY: number,
	isHolding: boolean,
	slopeK: number,
	allowSafeSlide: boolean,
	obs: ObstacleDef,
	out: SlideResult
): 0 | 1 | 2 {
	const x0 = obs.x;
	const y0 = obs.y;
	const w = obs.w ?? 1;
	const h = obs.h ?? 1;
	const x1 = x0 + w;
	const y1 = y0 + h;

	if (
		currX + SLIDE_HALO_RADIUS < x0 ||
		currX - SLIDE_HALO_RADIUS > x1 ||
		currY + SLIDE_HALO_RADIUS < y0 ||
		currY - SLIDE_HALO_RADIUS > y1
	) {
		return 0;
	}

	const orient = obs.orientation ?? 'bl';
	const canSlide = allowSafeSlide && obs.slideable !== false;
	const tri = getSlope45WorldVertices(obs);

	// Outward unit normal pointing from the solid triangle interior into open AIR
	// and signed perpendicular distance (positive = open air, negative = inside triangle).
	let nx: number;
	let ny: number;
	let signedDist: number;
	let hypAngle: number;

	if (orient === 'bl') {
		// Solid: bottom-left ((x0,y1),(x0,y0),(x1,y0)), air: top-right
		nx = SQRT2_INV;
		ny = SQRT2_INV;
		signedDist = (currX - x0 + (currY - y0) - w) * SQRT2_INV;
		hypAngle = -Math.PI * 0.25;
	} else if (orient === 'br') {
		// Solid: top-left ((x0,y1),(x1,y1),(x0,y0)), air: bottom-right
		nx = SQRT2_INV;
		ny = -SQRT2_INV;
		signedDist = (currX - x0 - (currY - y0)) * SQRT2_INV;
		hypAngle = Math.PI * 0.25;
	} else if (orient === 'tl') {
		// Solid: bottom-right ((x1,y1),(x1,y0),(x0,y0)), air: top-left
		nx = -SQRT2_INV;
		ny = SQRT2_INV;
		signedDist = (currY - y0 - (currX - x0)) * SQRT2_INV;
		hypAngle = Math.PI * 0.25;
	} else {
		// 'tr' — Solid: top-right ((x0,y1),(x1,y1),(x1,y0)), air: bottom-left
		nx = -SQRT2_INV;
		ny = -SQRT2_INV;
		signedDist = (w - (currX - x0) - (currY - y0)) * SQRT2_INV;
		hypAngle = -Math.PI * 0.25;
	}

	if (signedDist > SLIDE_HALO_RADIUS) return 0;

	const dirY = isHolding ? slopeK : -slopeK;
	const approachDot = nx + dirY * ny;
	if (
		canSlide &&
		Math.abs(approachDot) <= 0.15 &&
		signedDist >= -CORNER_BEVEL_TOLERANCE &&
		currX >= x0 &&
		currX <= x1
	) {
		const push = SLIDE_HALO_RADIUS - signedDist;
		out.clampedY = currY + push * (ny > 0 ? Math.SQRT2 : -Math.SQRT2);
		out.didSlide = true;
		out.slideAngleRad = hypAngle;
		return 1;
	}

	const rSq = FATAL_CORE_RADIUS * FATAL_CORE_RADIUS;
	if (
		circleHitsTriangle(currX, currY, rSq, tri) ||
		circleHitsTriangle((prevX + currX) * 0.5, (prevY + currY) * 0.5, rSq, tri) ||
		circleHitsTriangle(prevX, prevY, rSq, tri)
	) {
		return 2;
	}
	return 0;
}
