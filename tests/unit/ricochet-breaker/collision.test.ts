import { describe, expect, it } from 'vitest';
import {
	CHAMBER_PAD_TOP,
	CHAMBER_WIDTH,
	GRID_COLS,
	LAUNCH_Y
} from '#lib/games/ricochet-breaker/game/constants.js';
import {
	applyHorizontalStallGuard,
	computeAimRay,
	resolveBallBrickCollision
} from '#lib/games/ricochet-breaker/game/collision.js';
import { generateDescentRow } from '#lib/games/ricochet-breaker/game/row-generator.js';
import type { Ball, Brick } from '#lib/games/ricochet-breaker/game/types.js';

describe('Ricochet Breaker collision & row generator', () => {
	it('reflects cleanly off brick faces and nudges near-horizontal wall loops', () => {
		const brick: Brick = {
			active: true,
			col: 3,
			row: 2,
			hp: 5,
			maxHp: 5,
			kind: 'normal',
			hitFlash: 0,
			scalePunch: 0
		};
		const ball: Ball = {
			active: true,
			x: 3.5 * (CHAMBER_WIDTH / GRID_COLS),
			y: CHAMBER_PAD_TOP + 3 * 52 + 2,
			prevX: 3.5 * (CHAMBER_WIDTH / GRID_COLS),
			prevY: CHAMBER_PAD_TOP + 3 * 52 + 20,
			vx: 100,
			vy: -500,
			wallBounces: 0,
			recalling: false,
			scatterCooldown: 0
		};
		expect(resolveBallBrickCollision(ball, brick)).toBe(true);
		expect(ball.vy).toBeGreaterThan(0);

		const stalled: Ball = { ...ball, vx: 699, vy: 5, wallBounces: 3 };
		applyHorizontalStallGuard(stalled);
		expect(Math.abs(stalled.vy)).toBeGreaterThanOrEqual(72);
	});

	it('raycasts 1 wall bounce and cancels when dragged below launch baseline', () => {
		const cancelled = computeAimRay(210, 300, LAUNCH_Y + 20, []);
		expect(cancelled.valid).toBe(false);

		const bounceRay = computeAimRay(210, 400, LAUNCH_Y - 60, []);
		expect(bounceRay.valid).toBe(true);
		expect(bounceRay.bounced).toBe(true);
		expect(bounceRay.midX).toBeGreaterThan(390);
		expect(bounceRay.endX).toBeLessThan(bounceRay.midX);
	});

	it('always spawns 1 guaranteed +1 ball orb per row with valid columns', () => {
		let seed = 0.13;
		const rng = () => {
			seed = (seed * 9301 + 49297) % 233280;
			return seed / 233280;
		};
		for (let t = 1; t <= 20; t += 1) {
			const row = generateDescentRow(t, rng);
			const plusOrbs = row.pickups.filter((p) => p.kind === 'plus_ball');
			expect(plusOrbs).toHaveLength(1);
			expect(row.bricks.length).toBeGreaterThanOrEqual(1);
			const seen = new Set<number>();
			for (const b of row.bricks) {
				expect(seen.has(b.col)).toBe(false);
				seen.add(b.col);
			}
			for (const p of row.pickups) {
				expect(seen.has(p.col)).toBe(false);
				seen.add(p.col);
			}
		}
	});
});
