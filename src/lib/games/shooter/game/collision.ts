import { SHOOTER_WALL_THICKNESS } from '#lib/games/shooter/game/arenas.js';
import type { CoverRect, Point2D, ShooterArenaDef } from '#lib/games/shooter/game/types.js';

export interface MutablePoint2D {
	x: number;
	y: number;
}

/** Resolves circle collision against arena boundary walls and rectangular cover obstacles without allocations. */
export function resolveCircleArenaCollision(
	pos: MutablePoint2D,
	radius: number,
	arena: ShooterArenaDef
): void {
	const minX = SHOOTER_WALL_THICKNESS + radius;
	const maxX = arena.width - SHOOTER_WALL_THICKNESS - radius;
	const minY = SHOOTER_WALL_THICKNESS + radius;
	const maxY = arena.height - SHOOTER_WALL_THICKNESS - radius;

	if (pos.x < minX) pos.x = minX;
	else if (pos.x > maxX) pos.x = maxX;
	if (pos.y < minY) pos.y = minY;
	else if (pos.y > maxY) pos.y = maxY;

	for (let i = 0; i < arena.covers.length; i++) {
		pushCircleOutOfRect(pos, radius, arena.covers[i]);
	}

	if (pos.x < minX) pos.x = minX;
	else if (pos.x > maxX) pos.x = maxX;
	if (pos.y < minY) pos.y = minY;
	else if (pos.y > maxY) pos.y = maxY;
}

function pushCircleOutOfRect(pos: MutablePoint2D, radius: number, rect: CoverRect): void {
	const right = rect.x + rect.w;
	const bottom = rect.y + rect.h;
	const closestX = pos.x < rect.x ? rect.x : pos.x > right ? right : pos.x;
	const closestY = pos.y < rect.y ? rect.y : pos.y > bottom ? bottom : pos.y;
	const dx = pos.x - closestX;
	const dy = pos.y - closestY;
	const distSq = dx * dx + dy * dy;
	if (distSq >= radius * radius) return;

	if (distSq > 1e-8) {
		const dist = Math.sqrt(distSq);
		const overlap = radius - dist;
		pos.x += (dx / dist) * overlap;
		pos.y += (dy / dist) * overlap;
		return;
	}

	// Center lies inside rectangle: push out along nearest edge axis
	const leftPen = pos.x - rect.x;
	const rightPen = right - pos.x;
	const topPen = pos.y - rect.y;
	const bottomPen = bottom - pos.y;
	const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
	if (minPen === leftPen) pos.x = rect.x - radius;
	else if (minPen === rightPen) pos.x = right + radius;
	else if (minPen === topPen) pos.y = rect.y - radius;
	else pos.y = bottom + radius;
}

/** Returns parametric t in [0, 1] for first segment-AABB intersection, or -1 if disjoint. */
export function intersectSegmentRectT(
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	rect: CoverRect,
	padding = 0
): number {
	const dx = x2 - x1;
	const dy = y2 - y1;
	const minX = rect.x - padding;
	const maxX = rect.x + rect.w + padding;
	const minY = rect.y - padding;
	const maxY = rect.y + rect.h + padding;

	let tMin = 0;
	let tMax = 1;

	if (Math.abs(dx) < 1e-8) {
		if (x1 < minX || x1 > maxX) return -1;
	} else {
		const invDx = 1 / dx;
		let tx1 = (minX - x1) * invDx;
		let tx2 = (maxX - x1) * invDx;
		if (tx1 > tx2) {
			const tmp = tx1;
			tx1 = tx2;
			tx2 = tmp;
		}
		if (tx1 > tMin) tMin = tx1;
		if (tx2 < tMax) tMax = tx2;
		if (tMin > tMax) return -1;
	}

	if (Math.abs(dy) < 1e-8) {
		if (y1 < minY || y1 > maxY) return -1;
	} else {
		const invDy = 1 / dy;
		let ty1 = (minY - y1) * invDy;
		let ty2 = (maxY - y1) * invDy;
		if (ty1 > ty2) {
			const tmp = ty1;
			ty1 = ty2;
			ty2 = tmp;
		}
		if (ty1 > tMin) tMin = ty1;
		if (ty2 < tMax) tMax = ty2;
		if (tMin > tMax) return -1;
	}

	return tMin;
}

/** Clips a directional ray against arena perimeter walls and cover blocks into `outEnd`. */
export function clipRayToArenaAndCovers(
	originX: number,
	originY: number,
	dirX: number,
	dirY: number,
	maxRange: number,
	arena: ShooterArenaDef,
	outEnd: MutablePoint2D
): void {
	let bestT = 1;
	const rawEndX = originX + dirX * maxRange;
	const rawEndY = originY + dirY * maxRange;

	const minX = SHOOTER_WALL_THICKNESS;
	const maxX = arena.width - SHOOTER_WALL_THICKNESS;
	const minY = SHOOTER_WALL_THICKNESS;
	const maxY = arena.height - SHOOTER_WALL_THICKNESS;
	const dx = rawEndX - originX;
	const dy = rawEndY - originY;

	if (dx > 1e-8) bestT = Math.min(bestT, (maxX - originX) / dx);
	else if (dx < -1e-8) bestT = Math.min(bestT, (minX - originX) / dx);
	if (dy > 1e-8) bestT = Math.min(bestT, (maxY - originY) / dy);
	else if (dy < -1e-8) bestT = Math.min(bestT, (minY - originY) / dy);

	for (let i = 0; i < arena.covers.length; i++) {
		const t = intersectSegmentRectT(originX, originY, rawEndX, rawEndY, arena.covers[i], 0);
		if (t >= 0 && t < bestT) bestT = t;
	}

	const clampedT = bestT < 0 ? 0 : bestT;
	outEnd.x = originX + dx * clampedT;
	outEnd.y = originY + dy * clampedT;
}

/** Returns squared shortest distance between point (cx, cy) and segment (x1,y1)-(x2,y2). */
export function pointToSegmentDistSq(
	cx: number,
	cy: number,
	x1: number,
	y1: number,
	x2: number,
	y2: number
): number {
	const vx = x2 - x1;
	const vy = y2 - y1;
	const lenSq = vx * vx + vy * vy;
	if (lenSq <= 1e-8) {
		const dx = cx - x1;
		const dy = cy - y1;
		return dx * dx + dy * dy;
	}
	let t = ((cx - x1) * vx + (cy - y1) * vy) / lenSq;
	if (t < 0) t = 0;
	else if (t > 1) t = 1;
	const projX = x1 + vx * t;
	const projY = y1 + vy * t;
	const dx = cx - projX;
	const dy = cy - projY;
	return dx * dx + dy * dy;
}

export function pointInsideCover(x: number, y: number, arena: ShooterArenaDef, pad = 0): boolean {
	if (
		x < SHOOTER_WALL_THICKNESS + pad ||
		x > arena.width - SHOOTER_WALL_THICKNESS - pad ||
		y < SHOOTER_WALL_THICKNESS + pad ||
		y > arena.height - SHOOTER_WALL_THICKNESS - pad
	) {
		return true;
	}
	for (let i = 0; i < arena.covers.length; i++) {
		const c = arena.covers[i];
		if (x >= c.x - pad && x <= c.x + c.w + pad && y >= c.y - pad && y <= c.y + c.h + pad) {
			return true;
		}
	}
	return false;
}

export function hasLineOfSight(
	aX: number,
	aY: number,
	bX: number,
	bY: number,
	arena: ShooterArenaDef
): boolean {
	for (let i = 0; i < arena.covers.length; i++) {
		if (intersectSegmentRectT(aX, aY, bX, bY, arena.covers[i], 0) >= 0) {
			return false;
		}
	}
	return true;
}

export function distanceSq(a: Point2D, b: Point2D): number {
	const dx = a.x - b.x;
	const dy = a.y - b.y;
	return dx * dx + dy * dy;
}
