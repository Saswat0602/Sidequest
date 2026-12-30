import { FieldView } from '#lib/games/neon-dash/renderer/field.js';
import { stageClearEvents } from '../../fixtures/neon-dash-replays.js';
import { describe, expect, it } from 'vitest';
import { DashRun, stageDurationMs } from '#lib/games/neon-dash/game/run.js';
import { stages, type Obstacle } from '#lib/games/neon-dash/game/stages.js';
import { FIXED_DT, FixedStepAccumulator } from '#lib/platform/loop.js';

function runWith(...obstacles: Obstacle[]) {
	return new DashRun({ ...stages[0], obstacles });
}

describe('Neon Dash simulation', () => {
	it('jumps on a brief press and settles on the floor', () => {
		const run = runWith();
		run.press();
		run.release();
		run.step(FIXED_DT);
		expect(run.y).toBeGreaterThan(0);
		for (let i = 0; i < 30; i++) run.step(FIXED_DT);
		expect(run.y).toBe(0);
	});
	it('crashes on a spike and caps unfinished progress below 100', () => {
		const run = runWith({ type: 'spike', x: 3, y: 0 });
		for (let i = 0; i < 30; i++) run.step(FIXED_DT);
		expect(run.status).toBe('crashed');
		expect(run.percent).toBeLessThan(100);
	});
	it('triggers pads and consumes a nearby ring only once', () => {
		const run = runWith({ type: 'pad', x: 1, y: 0 }, { type: 'ring', x: 1.5, y: 2.5 });
		run.step(FIXED_DT);
		expect(run.vy).toBe(25);
		run.press();
		for (let i = 0; i < 8; i++) run.step(FIXED_DT);
		expect([...run.used]).toEqual([1, 1]);
	});
	it('flips gravity and lands on the ceiling', () => {
		const run = runWith({ type: 'portal_up', x: 1, y: 0 });
		for (let i = 0; i < 35; i++) run.step(FIXED_DT);
		expect(run.gravity).toBe(-1);
		expect(run.y).toBe(6);
		expect(run.grounded).toBe(true);
	});
});

it.each(stages.map((_, index) => index))(
	'clears stage %i with the same inputs at 60 and 144 Hz',
	(index) => {
		function replay(hz: number) {
			const run = new DashRun(stages[index]);
			const accumulator = new FixedStepAccumulator();
			const events = stageClearEvents[index];
			let cursor = 0;
			for (let frame = 0; frame < hz * 35 && run.status === 'running'; frame++) {
				accumulator.advance(1 / hz, (dt) => {
					while (cursor < events.length && Math.floor(events[cursor] / 2) <= run.tick) {
						if ((events[cursor] & 1) === 1) run.press();
						else run.release();
						cursor += 1;
					}
					run.step(dt);
				});
			}
			expect(run.status).toBe('cleared');
			expect(run.percent).toBe(100);
			expect(stageDurationMs(run.stage, 100)).toBeCloseTo(run.tick * FIXED_DT * 1000);
			return { elapsed: run.elapsed, used: [...run.used] };
		}
		expect(replay(144)).toEqual(replay(60));
	}
);

it.each([60, 120, 144])('scrolls smoothly across a long stage at %i Hz', (hz) => {
	const run = new DashRun({ ...stages[0], length: 2000, obstacles: [] });
	const view = new FieldView(run);
	const loop = new FixedStepAccumulator();
	function step(dt: number) {
		view.capture(run);
		run.step(dt);
	}
	let maxError = 0;
	for (let frame = 1; frame <= hz * 120; frame++) {
		const { alpha } = loop.advance(1 / hz, step);
		view.interpolate(run, alpha);
		const expected = run.speed * Math.max(0, frame / hz - FIXED_DT);
		maxError = Math.max(maxError, Math.abs(view.x - expected));
	}
	expect(maxError).toBeLessThan(1e-6);
	expect(run.tick).toBe(7200);
	expect(run.x).toBeCloseTo(run.speed * 120);
});
it('retains original IDs and overlapping blocks when seeking deep into an unordered stage', () => {
	const obstacles: Obstacle[] = Array.from({ length: 10000 }, (_, x) => ({
		type: 'ring',
		x,
		y: 2
	}));
	obstacles.unshift({ type: 'block', x: 9000, y: 0, w: 8 });
	const view = new FieldView(runWith(...obstacles));
	expect(view.ids[view.firstVisible(9007)]).toBe(0);
	expect(view.ids[view.firstVisible(9009)]).toBe(9009);
	expect(view.firstVisible(10001)).toBe(view.ids.length);
});

it.each(['spike', 'block'] as const)('sweeps a fast runner through a thin %s', (type) => {
	const run = runWith({ type: 'speed_fast', x: 1, y: 0, h: 7 }, { type, x: 2, y: 0, w: 0.05 });
	run.step(FIXED_DT);
	expect(run.speed).toBeCloseTo((run.stage.bpm / 15) * 1.25);
	run.step(0.35);
	expect(run.status).toBe('crashed');
});
it('restores base speed after a fast section and keeps timing local to the section', () => {
	const run = runWith(
		{ type: 'speed_fast', x: 2, y: 0, h: 7 },
		{ type: 'speed_normal', x: 12, y: 0, h: 7 }
	);
	for (let i = 0; i < 90; i++) run.step(FIXED_DT);
	expect(run.speed).toBeCloseTo(run.stage.bpm / 15);
	expect([...run.used]).toEqual([1, 1]);
	expect(stageDurationMs(run.stage, 10)).toBeLessThan((run.stage.length * 100) / run.speed);
});

it('collects tempo coins into a bitmask and preserves them across checkpoints', () => {
	const run = new DashRun(
		{
			...stages[0],
			obstacles: [
				{ type: 'coin', x: 1.5, y: 0.2, coinIndex: 0 },
				{ type: 'coin', x: 3.5, y: 0.2, coinIndex: 2 }
			]
		},
		true
	);
	let coins = 0;
	for (let i = 0; i < 40; i++) {
		run.step(FIXED_DT);
		if (run.effect === 'coin') coins += 1;
	}
	expect(coins).toBe(2);
	expect(run.coinMask).toBe(0b101);
	expect(run.checkpoint().coinMask).toBe(0b101);
	expect(new FieldView(run, 0, 2.5).checkpointX).toBe(2.5);
	expect(new FieldView(new DashRun(stages[0]), 0, 2.5).checkpointX).toBe(-Infinity);
});

it('toggles glide mode smoothly and crashes on oscillating saws', () => {
	const glideRun = runWith(
		{ type: 'portal_glide', x: 1, y: 0 },
		{ type: 'portal_cube', x: 14, y: 0 }
	);
	for (let i = 0; i < 12; i++) glideRun.step(FIXED_DT);
	expect(glideRun.mode).toBe('glide');
	const yBeforeHold = glideRun.y;
	glideRun.press();
	for (let i = 0; i < 20; i++) glideRun.step(FIXED_DT);
	expect(glideRun.y).toBeGreaterThan(yBeforeHold);
	glideRun.release();
	while (glideRun.mode === 'glide' && glideRun.status === 'running') glideRun.step(FIXED_DT);
	expect(glideRun.mode).toBe('cube');

	const sawRun = runWith({
		type: 'saw',
		x: 4,
		y: 0.2,
		radius: 0.65,
		ampY: 0,
		freqHz: 0
	});
	while (sawRun.status === 'running' && sawRun.tick < 60) sawRun.step(FIXED_DT);
	expect(sawRun.status).toBe('crashed');
});

it('supports slow/turbo speed gates and flip rings/pads deterministically', () => {
	const run = runWith(
		{ type: 'speed_slow', x: 1, y: 0, h: 7 },
		{ type: 'pad_flip', x: 3, y: 0 },
		{ type: 'speed_turbo', x: 6, y: 0, h: 7 }
	);
	const base = run.stage.bpm / 15;
	for (let i = 0; i < 6; i++) run.step(FIXED_DT);
	expect(run.speed).toBeCloseTo(base * 0.8);
	for (let i = 0; i < 60; i++) run.step(FIXED_DT);
	expect(run.gravity).toBe(-1);
	expect(run.speed).toBeCloseTo(base * 1.5);
	expect(stageDurationMs(run.stage, 10)).toBeGreaterThan(0);

	const ringRun = runWith({ type: 'ring_flip', x: 1.4, y: 0.6 });
	ringRun.press();
	ringRun.step(FIXED_DT);
	ringRun.step(FIXED_DT);
	expect(ringRun.gravity).toBe(-1);
	expect([...ringRun.used]).toEqual([1]);
});

it('restores independent practice snapshots with speed, gravity and consumed portals', () => {
	const run = new DashRun(
		{
			...stages[0],
			obstacles: [
				{ type: 'speed_fast', x: 1, y: 0, h: 7 },
				{ type: 'portal_up', x: 1, y: 0 }
			]
		},
		true
	);
	run.press();
	for (let i = 0; i < 12; i++) run.step(FIXED_DT);
	const mark = run.checkpoint();
	expect(mark.held).toBe(false);
	expect(mark.inputEvents).toHaveLength(0);
	expect(mark.gravity).toBe(-1);
	expect(mark.speed).toBe(run.speed);
	expect([...mark.used]).toEqual([1, 1]);
	const retry = mark.checkpoint();
	expect(retry).toEqual(mark);
	retry.used.fill(0);
	retry.step(FIXED_DT);
	expect(mark.x).toBe(run.x);
	expect([...mark.used]).toEqual([1, 1]);
	expect(new FieldView(mark, 50).markerX).toBe(-Infinity);
	expect(new FieldView(new DashRun(stages[0]), 50).markerX).toBe(stages[0].length / 2);
	expect(() => new DashRun(stages[0]).checkpoint()).toThrow();
});

it('emits a single bounded shatter and suppresses fragments with reduced motion', () => {
	const run = runWith({ type: 'spike', x: 1, y: 0 });
	while (run.status === 'running') run.step(FIXED_DT);
	const { effects } = new FieldView(run);
	let draws = 0;
	const ctx = {
		fillRect() {
			draws++;
		}
	} as unknown as CanvasRenderingContext2D;
	function paint() {
		draws = 0;
		effects.paint(ctx, 0, 300, 30, 'white');
		return draws;
	}
	effects.step(run, FIXED_DT, false, false);
	expect(paint()).toBe(20);
	for (let i = 0; i < 15; i++) effects.step(run, FIXED_DT, false, false);
	expect(paint()).toBe(0);
	const calm = new FieldView(run);
	calm.effects.step(run, FIXED_DT, false, true);
	calm.effects.paint(ctx, 0, 300, 30, 'white');
	expect(draws).toBe(0);
});
