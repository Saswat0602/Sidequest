import {
	BALL_SLOTS,
	CourtPose,
	SPARK_CAP,
	TRAIL_POINTS,
	drawCourt
} from '#lib/games/ping-pong/renderer/court.js';
import { describe, expect, it } from 'vitest';
import { Match, SMASH_COOLDOWN } from '#lib/games/ping-pong/game/match.js';
import { TABLE_THEME_ORDER, defaults } from '#lib/games/ping-pong/progression/state.js';
import { FixedStepAccumulator, FIXED_DT } from '#lib/platform/loop.js';

function court() {
	return new Match({ ...defaults, mode: 'duo' }, () => 0.5);
}

describe('Ping Pong match', () => {
	it('consumes an armed smash on contact and applies spin from paddle motion', () => {
		const match = court();
		match.serve = 0;
		match.axis[0] = 1;
		Object.assign(match.balls[0], { active: true, x: 55, y: 315, vx: -550 });
		expect(match.smash(0)).toBe(true);
		expect(match.smash(0)).toBe(false);
		match.step(FIXED_DT);
		expect(match.balls[0].vx).toBeGreaterThan(900);
		expect(match.balls[0].spin).toBeGreaterThan(0);
		expect(match.pads[0].armed).toBe(0);
		expect(match.pads[0].cooldown).toBeCloseTo(SMASH_COOLDOWN - FIXED_DT);
		expect(match.best).toBe(1);
	});

	it.each([
		[0, 'Multiball'],
		[1, 'Mega paddle'],
		[2, 'Goal shield'],
		[3, 'Hyper surge']
	])('applies %s and reports the named pickup and owner', (kind, title) => {
		const match = court();
		match.serve = 0;
		Object.assign(match.balls[0], { active: true, vx: 400, owner: 1 });
		Object.assign(match.orbs[0], { x: 500, y: 310, kind, life: 10 });
		match.step(FIXED_DT);
		expect(match.powerLabel).toBe(title);
		expect(match.powerOwner).toBe(1);
		expect(match.orbs[0].life).toBe(0);
		if (kind === 0) expect(match.balls.filter((ball) => ball.active)).toHaveLength(2);
		if (kind === 1) expect(match.pads[1].mega).toBeGreaterThan(8);
		if (kind === 2) expect(match.pads[1].shield).toBe(true);
		if (kind === 3) expect(match.balls[0].vx).toBeGreaterThan(400);
	});

	it('preserves the speed of a fully charged smash through Hyper Surge', () => {
		const match = court();
		match.serve = 0;
		const ball = match.balls[0];
		Object.assign(ball, { active: true, vx: 1420, charged: true });
		Object.assign(match.orbs[0], { x: 520, y: 310, kind: 3, life: 10 });

		match.step(FIXED_DT);
		expect(match.powerLabel).toBe('Hyper surge');
		expect(ball.vx).toBe(1420);
	});

	it('blocks one goal with a shield and settles the match on the next goal', () => {
		const match = new Match({ ...defaults, target: 5 }, () => 0.5);
		match.serve = 0;
		match.pads[1].shield = true;
		match.pads[0].score = 4;
		const ball = match.balls[0];
		Object.assign(ball, { active: true, x: 1007, vx: 450 });
		match.step(FIXED_DT);
		expect(match.pads[1].shield).toBe(false);
		expect(match.pads[0].score).toBe(4);
		Object.assign(ball, { x: 1007, vx: 450 });
		match.step(FIXED_DT);
		expect(match.winner).toBe(0);
		expect(match.pads[0].score).toBe(5);
	});

	it('keeps Classic clear of pickups and yields the same solo match at 60 and 144 Hz', () => {
		function replay(hz: number) {
			const match = new Match({ ...defaults, rules: 'classic' }, () => 0.592);
			const loop = new FixedStepAccumulator();
			for (let frame = 0; frame < hz * 20; frame++) {
				loop.advance(1 / hz, (dt, tick) => {
					match.axis[0] = tick % 88 < 44 ? -1 : 1;
					match.step(dt);
					expect(match.orbs[0].life).toBe(0);
				});
			}
			return { balls: match.balls, pads: match.pads, best: match.best };
		}
		expect(replay(144)).toEqual(replay(60));
	});
});

it.each([60, 120, 144])('renders continuous motion and snaps on a new serve at %i Hz', (hz) => {
	const match = court();
	match.serve = 0;
	const ball = match.balls[0];
	Object.assign(ball, { active: true, x: 200, y: 310, vx: 300 });
	const previous = new CourtPose(match);
	const pose = new CourtPose(match);
	const loop = new FixedStepAccumulator();
	function step(dt: number) {
		previous.capture(match);
		match.step(dt);
	}
	for (let frame = 1; frame <= hz; frame++) {
		const { alpha } = loop.advance(1 / hz, step);
		pose.interpolate(previous, match, alpha);
		if (frame >= 3) expect(pose.balls[0].x).toBeCloseTo(200 + 300 * (frame / hz - FIXED_DT));
	}
	expect(ball.x).toBeCloseTo(500);
	ball.x = 990;
	ball.active = false;
	match.serve = FIXED_DT;
	step(FIXED_DT);
	pose.interpolate(previous, match, 0.25);
	expect(pose.balls[0].x).toBe(500);
});

interface RecordedDrawOps {
	moveTos: Array<[number, number]>;
	lineTos: Array<[number, number]>;
	fillCalls: number;
}

function createMockCtx(): { ctx: CanvasRenderingContext2D; ops: RecordedDrawOps } {
	const ops: RecordedDrawOps = { moveTos: [], lineTos: [], fillCalls: 0 };
	const stub = {
		fillStyle: '',
		strokeStyle: '',
		lineWidth: 1,
		globalAlpha: 1,
		lineCap: 'butt',
		lineJoin: 'miter',
		textAlign: 'left',
		textBaseline: 'alphabetic',
		font: '10px sans-serif',
		fillRect() {},
		strokeRect() {},
		beginPath() {},
		arc() {},
		moveTo(x: number, y: number) {
			ops.moveTos.push([x, y]);
		},
		lineTo(x: number, y: number) {
			ops.lineTos.push([x, y]);
		},
		stroke() {},
		setLineDash() {},
		closePath() {},
		fill() {
			ops.fillCalls += 1;
		},
		fillText() {}
	};
	return { ctx: stub as unknown as CanvasRenderingContext2D, ops };
}

describe('Ping Pong stats counters, CourtPose ring buffer & serve arrow', () => {
	it('tracks smashHits, smashAces, shieldSaves, best, powerHits, and resets deterministically', () => {
		const match = new Match({ ...defaults, mode: 'duo', target: 5 }, () => 0.5);
		match.serve = 0;

		// 1) Armed smash return increments smashHits and best
		match.axis[0] = 1;
		Object.assign(match.balls[0], { active: true, x: 55, y: 310, vx: -550, vy: 0 });
		expect(match.smash(0)).toBe(true);
		match.step(FIXED_DT);
		expect(match.smashHits).toBe(1);
		expect(match.hits).toBe(1);
		expect(match.best).toBe(1);
		expect(match.balls[0].charged).toBe(true);

		// 2) Power pickup increments powerHits
		Object.assign(match.orbs[0], { x: match.balls[0].x, y: match.balls[0].y, kind: 2, life: 10 });
		match.step(FIXED_DT);
		expect(match.powerHits).toBe(1);
		expect(match.pads[0].shield).toBe(true);

		// 3) Shield blocks goal on left side -> increments shieldSaves without scoring
		Object.assign(match.balls[0], { active: true, x: -7, y: 310, vx: -600, vy: 0 });
		match.step(FIXED_DT);
		expect(match.shieldSaves).toBe(1);
		expect(match.pads[1].score).toBe(0);
		expect(match.pads[0].shield).toBe(false);

		// 4) Unshielded charged smash goal on right side -> increments smashAces & score
		Object.assign(match.balls[0], {
			active: true,
			x: 1007,
			y: 310,
			vx: 900,
			vy: 0,
			charged: true
		});
		match.step(FIXED_DT);
		expect(match.smashAces).toBe(1);
		expect(match.pads[0].score).toBe(1);

		// 5) Fresh deterministic reset starts all counters at zero and reproduces identical state
		const freshA = new Match({ ...defaults, mode: 'solo', ai: 'pro', target: 7 }, () => 0.25);
		const freshB = new Match({ ...defaults, mode: 'solo', ai: 'pro', target: 7 }, () => 0.25);
		expect(freshA.smashHits).toBe(0);
		expect(freshA.smashAces).toBe(0);
		expect(freshA.shieldSaves).toBe(0);
		expect(freshA.best).toBe(0);
		expect(freshA.powerHits).toBe(0);
		expect(freshA.hits).toBe(0);
		for (let tick = 0; tick < 120; tick++) {
			freshA.step(FIXED_DT);
			freshB.step(FIXED_DT);
		}
		expect(freshA.balls).toEqual(freshB.balls);
		expect(freshA.pads).toEqual(freshB.pads);
		expect(freshA.hits).toBe(freshB.hits);
	});

	it('clears the CourtPose spin trail ring buffer on generation change, !active, serve > 0, and resetPose', () => {
		const match = court();
		match.serve = 0;
		const ball = match.balls[0];
		Object.assign(ball, { active: true, generation: 1, x: 200, y: 310, vx: 300 });
		const prev = new CourtPose(match);
		const pose = new CourtPose(match);

		expect(pose.trailX.length).toBe(BALL_SLOTS * TRAIL_POINTS);
		for (let stepIdx = 0; stepIdx < TRAIL_POINTS + 4; stepIdx++) {
			prev.capture(match);
			ball.x += 10;
			pose.interpolate(prev, match, 1);
		}
		expect(pose.trailCount[0]).toBe(TRAIL_POINTS);

		// 1) Ball generation change resets trail count to 0 then records the new point
		ball.generation = 2;
		prev.capture(match);
		ball.x += 10;
		pose.interpolate(prev, match, 1);
		expect(pose.trailCount[0]).toBe(1);
		expect(pose.trailGen[0]).toBe(2);

		// 2) !ball.active clears trailCount immediately
		ball.active = false;
		pose.interpolate(prev, match, 1);
		expect(pose.trailCount[0]).toBe(0);

		// Rebuild trail, then verify match.serve > 0 clears trailCount
		ball.active = true;
		for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
			prev.capture(match);
			ball.x += 10;
			pose.interpolate(prev, match, 1);
		}
		expect(pose.trailCount[0]).toBe(4);
		match.serve = 0.5;
		pose.interpolate(prev, match, 1);
		expect(pose.trailCount[0]).toBe(0);

		// Rebuild trail + recoil/sparks, then verify resetPose() clears everything
		match.serve = 0;
		for (let stepIdx = 0; stepIdx < 3; stepIdx++) {
			prev.capture(match);
			ball.x += 10;
			pose.interpolate(prev, match, 1);
		}
		pose.triggerRecoil(0, true);
		pose.spawnSparks(100, 310, 1, 6, 1);
		expect(pose.trailCount[0]).toBe(3);
		expect(pose.recoilOffset[0]).toBeLessThan(0);

		pose.resetPose(match);
		expect(pose.trailCount[0]).toBe(0);
		expect(pose.recoilOffset).toEqual([0, 0]);
		for (let i = 0; i < SPARK_CAP; i++) {
			expect(pose.sparkLife[i]).toBe(0);
		}
	});

	it('draws the serve direction arrow only when match.serve > 0 and supports all 4 themes in Day and Night', () => {
		const match = court();
		const pose = new CourtPose(match);

		// During serve countdown (direction +1 -> arrow at x=522..576)
		match.serve = 0.5;
		match.direction = 1;
		const servingRight = createMockCtx();
		drawCourt(servingRight.ctx, match, true, pose, 'slate');
		expect(servingRight.ops.moveTos).toContainEqual([522, 310]);
		expect(servingRight.ops.lineTos).toContainEqual([572, 310]);
		expect(servingRight.ops.lineTos).toContainEqual([561, 301]);

		// During serve countdown (direction -1 -> arrow at x=478..424)
		match.direction = -1;
		const servingLeft = createMockCtx();
		drawCourt(servingLeft.ctx, match, false, pose, 'wood');
		expect(servingLeft.ops.moveTos).toContainEqual([478, 310]);
		expect(servingLeft.ops.lineTos).toContainEqual([428, 310]);
		expect(servingLeft.ops.lineTos).toContainEqual([439, 301]);

		// After serve launch (match.serve === 0), no serve arrow segments/fills are drawn
		match.serve = 0;
		match.balls[0].active = true;
		for (const theme of TABLE_THEME_ORDER) {
			for (const night of [true, false]) {
				const live = createMockCtx();
				drawCourt(live.ctx, match, night, pose, theme);
				expect(live.ops.moveTos).not.toContainEqual([522, 310]);
				expect(live.ops.moveTos).not.toContainEqual([478, 310]);
			}
		}
	});
});
