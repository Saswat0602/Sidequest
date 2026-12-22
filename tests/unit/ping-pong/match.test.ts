import { CourtPose } from '#lib/games/ping-pong/renderer/court.js';
import { describe, expect, it } from 'vitest';
import { Match, SMASH_COOLDOWN } from '#lib/games/ping-pong/game/match.js';
import { defaults } from '#lib/games/ping-pong/progression/state.js';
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
