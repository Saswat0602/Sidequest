import {
	BALL_RADIUS,
	BRICK_GAP,
	CANCEL_AIM_DELTA_Y,
	CELL_H,
	CELL_W,
	CHAMBER_PAD_TOP,
	CHAMBER_WIDTH,
	HORIZONTAL_STALL_NUDGE_VY,
	HORIZONTAL_STALL_VY_THRESHOLD,
	LAUNCH_Y,
	MIN_AIM_ANGLE_RAD
} from '#lib/games/ricochet-breaker/game/constants.js';
import type { AimRayResult, Ball, Brick } from '#lib/games/ricochet-breaker/game/types.js';

export function clampLaunchX(x: number): number {
	const margin = BALL_RADIUS + 10;
	return x < margin ? margin : x > CHAMBER_WIDTH - margin ? CHAMBER_WIDTH - margin : x;
}

/** Prevents near-horizontal endless wall-to-wall ball loops. */
export function applyHorizontalStallGuard(ball: Ball): void {
	if (Math.abs(ball.vy) < HORIZONTAL_STALL_VY_THRESHOLD && ball.wallBounces >= 2) {
		const speed = Math.hypot(ball.vx, ball.vy) || 1;
		const signY = ball.vy >= 0 ? 1 : -1;
		const nextVy = signY * Math.max(HORIZONTAL_STALL_NUDGE_VY, Math.abs(ball.vy));
		const nextVxAbs = Math.sqrt(Math.max(1, speed * speed - nextVy * nextVy));
		ball.vy = nextVy;
		ball.vx = ball.vx >= 0 ? nextVxAbs : -nextVxAbs;
	}
}

/**
 * Closest-point circle-vs-AABB hit check with exact positional push-out and normal bounce.
 * Mutates ball position & velocity in place (zero allocations).
 */
export function resolveBallBrickCollision(ball: Ball, brick: Brick): boolean {
	if (!brick.active || brick.hp <= 0) return false;
	const rx = brick.col * CELL_W + BRICK_GAP;
	const ry = CHAMBER_PAD_TOP + brick.row * CELL_H + BRICK_GAP;
	const rw = CELL_W - BRICK_GAP * 2;
	const rh = CELL_H - BRICK_GAP * 2;

	const cx = ball.x < rx ? rx : ball.x > rx + rw ? rx + rw : ball.x;
	const cy = ball.y < ry ? ry : ball.y > ry + rh ? ry + rh : ball.y;
	const dx = ball.x - cx;
	const dy = ball.y - cy;
	const distSq = dx * dx + dy * dy;
	if (distSq >= BALL_RADIUS * BALL_RADIUS) return false;

	const absDx = Math.abs(dx);
	const absDy = Math.abs(dy);
	if (distSq > 1e-6) {
		if (absDx > absDy) {
			ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
			ball.x = cx + (dx > 0 ? BALL_RADIUS : -BALL_RADIUS);
		} else {
			ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
			ball.y = cy + (dy > 0 ? BALL_RADIUS : -BALL_RADIUS);
		}
	} else {
		// Ball center penetrated inside AABB — eject toward previous side.
		if (
			Math.abs(ball.prevY - (ry + rh * 0.5)) * rw >=
			Math.abs(ball.prevX - (rx + rw * 0.5)) * rh
		) {
			ball.vy = ball.prevY < ry + rh * 0.5 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
			ball.y = ball.prevY < ry + rh * 0.5 ? ry - BALL_RADIUS : ry + rh + BALL_RADIUS;
		} else {
			ball.vx = ball.prevX < rx + rw * 0.5 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
			ball.x = ball.prevX < rx + rw * 0.5 ? rx - BALL_RADIUS : rx + rw + BALL_RADIUS;
		}
	}
	return true;
}

function raycastFirstHit(
	ox: number,
	oy: number,
	dx: number,
	dy: number,
	maxDist: number,
	bricks: readonly Brick[]
): { dist: number; hitWall: boolean; nx: number; ny: number } {
	let bestT = maxDist;
	let hitWall = false;
	let nx = 0;
	let ny = 0;

	if (dx < -1e-6) {
		const t = (BALL_RADIUS - ox) / dx;
		if (t > 0.01 && t < bestT) {
			bestT = t;
			hitWall = true;
			nx = 1;
			ny = 0;
		}
	} else if (dx > 1e-6) {
		const t = (CHAMBER_WIDTH - BALL_RADIUS - ox) / dx;
		if (t > 0.01 && t < bestT) {
			bestT = t;
			hitWall = true;
			nx = -1;
			ny = 0;
		}
	}
	if (dy < -1e-6) {
		const t = (CHAMBER_PAD_TOP + BALL_RADIUS - oy) / dy;
		if (t > 0.01 && t < bestT) {
			bestT = t;
			hitWall = true;
			nx = 0;
			ny = 1;
		}
	}

	// Slab intersection against active brick AABBs (expanded by BALL_RADIUS)
	for (let i = 0; i < bricks.length; i += 1) {
		const b = bricks[i];
		if (!b.active || b.hp <= 0) continue;
		const minX = b.col * CELL_W + BRICK_GAP - BALL_RADIUS;
		const maxX = (b.col + 1) * CELL_W - BRICK_GAP + BALL_RADIUS;
		const minY = CHAMBER_PAD_TOP + b.row * CELL_H + BRICK_GAP - BALL_RADIUS;
		const maxY = CHAMBER_PAD_TOP + (b.row + 1) * CELL_H - BRICK_GAP + BALL_RADIUS;

		let tMin = 0.01;
		let tMax = bestT;
		if (Math.abs(dx) < 1e-6) {
			if (ox < minX || ox > maxX) continue;
		} else {
			const tx1 = (minX - ox) / dx;
			const tx2 = (maxX - ox) / dx;
			tMin = Math.max(tMin, Math.min(tx1, tx2));
			tMax = Math.min(tMax, Math.max(tx1, tx2));
			if (tMin > tMax) continue;
		}
		if (Math.abs(dy) < 1e-6) {
			if (oy < minY || oy > maxY) continue;
		} else {
			const ty1 = (minY - oy) / dy;
			const ty2 = (maxY - oy) / dy;
			tMin = Math.max(tMin, Math.min(ty1, ty2));
			tMax = Math.min(tMax, Math.max(ty1, ty2));
			if (tMin > tMax) continue;
		}
		if (tMin > 0.01 && tMin < bestT) {
			bestT = tMin;
			hitWall = false;
			nx = 0;
			ny = 0;
		}
	}

	return { dist: bestT, hitWall, nx, ny };
}

/** Computes a crisp 1-bounce wall + first-brick aim preview; cancels if dragged below launch line. */
export function computeAimRay(
	launchX: number,
	targetX: number,
	targetY: number,
	bricks: readonly Brick[]
): AimRayResult {
	const rawDy = targetY - LAUNCH_Y;
	if (rawDy > CANCEL_AIM_DELTA_Y) {
		return {
			valid: false,
			angleRad: -Math.PI * 0.5,
			startX: launchX,
			startY: LAUNCH_Y,
			midX: launchX,
			midY: LAUNCH_Y,
			bounced: false,
			endX: launchX,
			endY: LAUNCH_Y
		};
	}

	const rawDx = targetX - launchX;
	let angle = Math.atan2(rawDy, rawDx);
	const minNeg = -MIN_AIM_ANGLE_RAD;
	const maxNeg = -(Math.PI - MIN_AIM_ANGLE_RAD);
	if (angle > minNeg) angle = minNeg;
	if (angle < maxNeg) angle = maxNeg;

	const dx = Math.cos(angle);
	const dy = Math.sin(angle);
	const first = raycastFirstHit(launchX, LAUNCH_Y, dx, dy, 640, bricks);
	const midX = launchX + dx * first.dist;
	const midY = LAUNCH_Y + dy * first.dist;

	if (!first.hitWall) {
		return {
			valid: true,
			angleRad: angle,
			startX: launchX,
			startY: LAUNCH_Y,
			midX,
			midY,
			bounced: false,
			endX: midX,
			endY: midY
		};
	}

	const rdx = first.nx !== 0 ? -dx : dx;
	const rdy = first.ny !== 0 ? -dy : dy;
	const second = raycastFirstHit(midX, midY, rdx, rdy, 220, bricks);
	return {
		valid: true,
		angleRad: angle,
		startX: launchX,
		startY: LAUNCH_Y,
		midX,
		midY,
		bounced: true,
		endX: midX + rdx * second.dist,
		endY: midY + rdy * second.dist
	};
}
