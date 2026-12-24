import { describe, expect, it } from 'vitest';
import { DashRun } from '#lib/games/neon-dash/game/run.js';
import { stages, type Obstacle } from '#lib/games/neon-dash/game/stages.js';
import { FieldEffects, paintHorizon } from '#lib/games/neon-dash/renderer/field-effects.js';
import { drawField, FieldView } from '#lib/games/neon-dash/renderer/field.js';
import { FIXED_DT } from '#lib/platform/loop.js';

interface DrawRecord {
	readonly op: string;
	readonly fillStyle: string | CanvasGradient | CanvasPattern;
	readonly strokeStyle: string | CanvasGradient | CanvasPattern;
	readonly globalAlpha: number;
	readonly lineWidth: number;
	readonly args: readonly number[];
}

function createMockContext(recordOps = true): {
	ctx: CanvasRenderingContext2D;
	ops: DrawRecord[];
} {
	const ops: DrawRecord[] = [];
	const state = {
		fillStyle: '' as string | CanvasGradient | CanvasPattern,
		strokeStyle: '' as string | CanvasGradient | CanvasPattern,
		globalAlpha: 1,
		lineWidth: 1,
		font: ''
	};

	const record = (op: string, ...args: number[]) => {
		if (!recordOps) return;
		ops.push({
			op,
			fillStyle: state.fillStyle,
			strokeStyle: state.strokeStyle,
			globalAlpha: state.globalAlpha,
			lineWidth: state.lineWidth,
			args
		});
	};

	const ctx = {
		get fillStyle() {
			return state.fillStyle;
		},
		set fillStyle(value: string | CanvasGradient | CanvasPattern) {
			state.fillStyle = value;
		},
		get strokeStyle() {
			return state.strokeStyle;
		},
		set strokeStyle(value: string | CanvasGradient | CanvasPattern) {
			state.strokeStyle = value;
		},
		get globalAlpha() {
			return state.globalAlpha;
		},
		set globalAlpha(value: number) {
			state.globalAlpha = value;
		},
		get lineWidth() {
			return state.lineWidth;
		},
		set lineWidth(value: number) {
			state.lineWidth = value;
		},
		get font() {
			return state.font;
		},
		set font(value: string) {
			state.font = value;
		},
		save() {
			record('save');
		},
		restore() {
			record('restore');
		},
		translate(x: number, y: number) {
			record('translate', x, y);
		},
		rotate(angle: number) {
			record('rotate', angle);
		},
		beginPath() {
			record('beginPath');
		},
		moveTo(x: number, y: number) {
			record('moveTo', x, y);
		},
		lineTo(x: number, y: number) {
			record('lineTo', x, y);
		},
		arc(x: number, y: number, r: number, start: number, end: number) {
			record('arc', x, y, r, start, end);
		},
		rect(x: number, y: number, w: number, h: number) {
			record('rect', x, y, w, h);
		},
		roundRect(x: number, y: number, w: number, h: number, r: number) {
			record('roundRect', x, y, w, h, r);
		},
		fillRect(x: number, y: number, w: number, h: number) {
			record('fillRect', x, y, w, h);
		},
		strokeRect(x: number, y: number, w: number, h: number) {
			record('strokeRect', x, y, w, h);
		},
		fillText(_text: string, x: number, y: number) {
			record('fillText', x, y);
		},
		fill() {
			record('fill');
		},
		stroke() {
			record('stroke');
		}
	} as unknown as CanvasRenderingContext2D;

	return { ctx, ops };
}

function runWith(...obstacles: Obstacle[]) {
	return new DashRun({ ...stages[0], obstacles });
}

describe('Neon Dash field renderer and effects', () => {
	it('handles crashed state differently under calm=false (shatter) vs calm=true (coral cube)', () => {
		const run = runWith({ type: 'spike', x: 1, y: 0 });
		while (run.status === 'running') run.step(FIXED_DT);

		const view = new FieldView(run);
		view.effects.step(run, FIXED_DT, false, false);
		view.interpolate(run, 1);

		const motion = createMockContext();
		drawField(motion.ctx, run, view, 960, 540, '#8cd6e2', true, false);
		const shatterRects = motion.ops.filter(
			(op) => op.op === 'fillRect' && op.fillStyle === '#8cd6e2'
		);
		expect(shatterRects).toHaveLength(20);
		expect(motion.ops.some((op) => op.op === 'roundRect')).toBe(false);

		const calm = createMockContext();
		drawField(calm.ctx, run, view, 960, 540, '#8cd6e2', false, true);
		expect(calm.ops.some((op) => op.op === 'roundRect' && op.fillStyle === '#ef9a93')).toBe(true);
		expect(calm.ops.some((op) => op.op === 'rotate')).toBe(false);
	});

	it('suppresses beat pulse, airborne rotation, and horizon scroll when calm=true', () => {
		const run = runWith();
		run.press();
		run.step(FIXED_DT);
		run.step(FIXED_DT);

		const view = new FieldView(run);
		view.interpolate(run, 1);

		const animated = createMockContext();
		drawField(animated.ctx, run, view, 960, 540, '#f5c475', true, false);
		expect(animated.ops.some((op) => op.op === 'rotate')).toBe(true);

		const reduced = createMockContext();
		drawField(reduced.ctx, run, view, 960, 540, '#f5c475', true, true);
		expect(reduced.ops.some((op) => op.op === 'rotate')).toBe(false);

		const horizonCalmA = createMockContext();
		const horizonCalmB = createMockContext();
		view.x = 0;
		drawField(horizonCalmA.ctx, run, view, 960, 540, '#f5c475', false, true);
		view.x = 50;
		drawField(horizonCalmB.ctx, run, view, 960, 540, '#f5c475', false, true);
		const rectsA = horizonCalmA.ops
			.filter((op) => op.op === 'rect')
			.map((op) => op.args.slice(0, 4));
		const rectsB = horizonCalmB.ops
			.filter((op) => op.op === 'rect')
			.map((op) => op.args.slice(0, 4));
		expect(rectsB).toEqual(rectsA);
	});

	it('renders distinct speed gates and gravity portals across Day and Night modes', () => {
		const run = runWith(
			{ type: 'speed_fast', x: 2, y: 0, h: 7 },
			{ type: 'speed_normal', x: 4, y: 0, h: 7 },
			{ type: 'portal_up', x: 6, y: 0 },
			{ type: 'portal_down', x: 8, y: 4.5 }
		);
		const view = new FieldView(run, 40);

		const night = createMockContext();
		drawField(night.ctx, run, view, 960, 540, '#9cdbb4', true, false);
		const fastStrokeNight = night.ops.find(
			(op) => op.op === 'stroke' && op.strokeStyle === '#f5cc86'
		);
		const normalStrokeNight = night.ops.find(
			(op) => op.op === 'stroke' && op.strokeStyle === '#a7b0d5'
		);
		const portalStrokeNight = night.ops.find(
			(op) => op.op === 'stroke' && op.strokeStyle === '#9adaca'
		);
		expect(fastStrokeNight).toBeDefined();
		expect(normalStrokeNight).toBeDefined();
		expect(portalStrokeNight).toBeDefined();

		const day = createMockContext();
		drawField(day.ctx, run, view, 960, 540, '#f5c475', false, false);
		expect(day.ops.some((op) => op.op === 'stroke' && op.strokeStyle === '#954b16')).toBe(true);
		expect(day.ops.some((op) => op.op === 'stroke' && op.strokeStyle === '#3f4b75')).toBe(true);
		expect(day.ops.some((op) => op.op === 'stroke' && op.strokeStyle === '#146351')).toBe(true);
	});

	it('paints horizon silhouettes cleanly for zero, negative, and wide viewports', () => {
		for (const [width, scroll] of [
			[960, 0],
			[960, -14.5],
			[2560, 120]
		] as const) {
			const { ctx, ops } = createMockContext();
			paintHorizon(ctx, width, 450, 60, scroll, true);
			const rects = ops.filter((op) => op.op === 'rect');
			expect(rects.length).toBeGreaterThan(0);
			expect(rects.length).toBeLessThan(200);
			for (const r of rects) {
				expect(r.args.every((n) => Number.isFinite(n))).toBe(true);
				expect(r.args[2]).toBeGreaterThan(0);
				expect(r.args[3]).toBeGreaterThan(0);
			}
			expect(ctx.globalAlpha).toBe(1);
		}
	});

	it('emits bounded jump/land dust and wraps the 32-particle ring buffer cleanly', () => {
		const run = runWith();
		const effects = new FieldEffects();
		let draws = 0;
		const ctx = {
			fillRect() {
				draws++;
			}
		} as unknown as CanvasRenderingContext2D;

		run.press();
		run.release();
		run.step(FIXED_DT);
		effects.step(run, FIXED_DT, false, false);
		draws = 0;
		effects.paint(ctx, 0, 300, 30, '#8cd6e2');
		expect(draws).toBe(6);

		for (let i = 0; i < 6; i++) {
			run.tick += 1;
			run.effect = 'jump';
			effects.step(run, FIXED_DT, true, false);
		}
		draws = 0;
		effects.paint(ctx, 0, 300, 30, '#8cd6e2');
		expect(draws).toBeLessThanOrEqual(32);

		for (let i = 0; i < 12; i++) effects.step(run, FIXED_DT, false, false);
		draws = 0;
		effects.paint(ctx, 0, 300, 30, '#8cd6e2');
		expect(draws).toBe(0);
	});

	it('returns safely on zero/negative viewport dimensions and resets block lineWidth after thick obstacles', () => {
		const run = runWith(
			{ type: 'speed_fast', x: 2, y: 0, h: 7 },
			{ type: 'ring', x: 3, y: 1.5 },
			{ type: 'block', x: 5, y: 0, w: 2, h: 1 }
		);
		const view = new FieldView(run);

		const zeroHeight = createMockContext();
		drawField(zeroHeight.ctx, run, view, 960, 0, '#8cd6e2', true, false);
		expect(zeroHeight.ops).toHaveLength(0);

		const zeroTile = createMockContext();
		paintHorizon(zeroTile.ctx, 0, 300, 0, 0, true);
		expect(zeroTile.ops).toHaveLength(0);

		const rendered = createMockContext();
		drawField(rendered.ctx, run, view, 960, 540, '#8cd6e2', true, false);
		const blockStroke = rendered.ops.find((op) => op.op === 'strokeRect');
		expect(blockStroke).toBeDefined();
		expect(blockStroke?.lineWidth).toBe(1);
	});
});
