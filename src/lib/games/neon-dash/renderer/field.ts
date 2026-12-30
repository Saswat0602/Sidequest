import { FieldEffects, paintHorizon } from './field-effects.js';
import { CEILING, evalSawY, type DashRun } from '../game/run.js';
import type { Obstacle } from '../game/stages.js';
import { getDashTheme, type DashThemePalette } from './themes.js';

export class FieldView {
	readonly effects = new FieldEffects();
	readonly ids: number[];
	private readonly rightEdges: Float64Array;
	private previousX = 0;
	private previousY = 0;
	private previousTime = 0;
	x = 0;
	y = 0;
	elapsed = 0;

	readonly markerX: number;
	readonly markerLabel: string;
	readonly checkpointX: number;
	constructor(run: DashRun, best = 0, checkpointX = -Infinity) {
		this.markerX =
			!run.practice && best > 0 && best < 100 ? (run.stage.length * best) / 100 : -Infinity;
		this.markerLabel = 'Best ' + best + '%';
		this.checkpointX = run.practice && checkpointX > 0 ? checkpointX : -Infinity;
		const obstacles = run.stage.obstacles;
		this.ids = obstacles.map((_, id) => id).sort((a, b) => obstacles[a].x - obstacles[b].x);
		// Prefix maxima keep wide blocks visible after their left edge scrolls away.
		this.rightEdges = new Float64Array(this.ids.length);
		let right = -Infinity;
		for (let i = 0; i < this.ids.length; i++) {
			const obstacle = obstacles[this.ids[i]];
			right = Math.max(right, obstacle.x + (obstacle.w ?? 1));
			this.rightEdges[i] = right;
		}
		this.capture(run);
	}

	firstVisible(left: number) {
		let low = 0;
		let high = this.ids.length;
		while (low < high) {
			const mid = (low + high) >>> 1;
			if (this.rightEdges[mid] < left) low = mid + 1;
			else high = mid;
		}
		return low;
	}

	capture(run: DashRun) {
		this.previousX = run.x;
		this.previousY = run.y;
		this.previousTime = run.elapsed;
	}

	interpolate(run: DashRun, alpha: number) {
		const fraction = run.status === 'running' ? alpha : 1;
		this.x = this.previousX + (run.x - this.previousX) * fraction;
		this.y = this.previousY + (run.y - this.previousY) * fraction;
		this.elapsed = this.previousTime + (run.elapsed - this.previousTime) * fraction;
	}
}

function paintSpeedGate(
	ctx: CanvasRenderingContext2D,
	o: Obstacle,
	x: number,
	floor: number,
	tile: number,
	used: boolean,
	night: boolean
) {
	const count = o.type === 'speed_turbo' ? 3 : o.type === 'speed_fast' ? 2 : 1;
	const dir = o.type === 'speed_slow' ? -1 : 1;
	ctx.globalAlpha = used ? 0.25 : 0.9;
	ctx.strokeStyle =
		o.type === 'speed_turbo'
			? night
				? '#e68c84'
				: '#a83b37'
			: o.type === 'speed_fast'
				? night
					? '#f5cc86'
					: '#954b16'
				: o.type === 'speed_slow'
					? night
						? '#9adaca'
						: '#146351'
					: night
						? '#a7b0d5'
						: '#3f4b75';
	ctx.lineWidth = tile * 0.08;
	ctx.beginPath();
	for (let row = 0; row < CEILING; row++) {
		const top = floor - (row + 0.8) * tile;
		for (let k = 0; k < count; k++) {
			const step = count === 3 ? 0.28 : 0.43;
			const left = x + (0.15 + k * step) * tile;
			const tip = left + dir * tile * 0.24;
			ctx.moveTo(left, top);
			ctx.lineTo(tip, top + tile * 0.3);
			ctx.lineTo(left, top + tile * 0.6);
		}
	}
	ctx.stroke();
	ctx.globalAlpha = 1;
}

function paintObstacle(
	ctx: CanvasRenderingContext2D,
	o: Obstacle,
	x: number,
	floor: number,
	tile: number,
	used: boolean,
	night: boolean,
	elapsed: number,
	theme: DashThemePalette
) {
	const y = floor - o.y * tile;
	if (
		o.type === 'speed_fast' ||
		o.type === 'speed_normal' ||
		o.type === 'speed_slow' ||
		o.type === 'speed_turbo'
	) {
		paintSpeedGate(ctx, o, x, floor, tile, used, night);
		return;
	}
	if (o.type === 'coin') {
		if (used) return;
		const bob = Math.sin(elapsed * 4.5 + o.x) * tile * 0.08;
		const cx = x + tile * 0.5;
		const cy = y - tile * 0.5 + bob;
		ctx.strokeStyle = night ? '#e8c468' : '#a9741a';
		ctx.fillStyle = night ? '#e8c468' : '#a9741a';
		ctx.lineWidth = Math.max(2, tile * 0.07);
		ctx.beginPath();
		ctx.arc(cx, cy, tile * 0.34, 0, Math.PI * 2);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(cx, cy, tile * 0.14, 0, Math.PI * 2);
		ctx.fill();
		return;
	}
	if (o.type === 'saw') {
		const sy = evalSawY(o, elapsed);
		const cx = x + tile * 0.5;
		const cy = floor - (sy + 0.5) * tile;
		const r = (o.radius ?? 0.58) * tile;
		ctx.save();
		ctx.translate(cx, cy);
		ctx.rotate(elapsed * 7);
		ctx.fillStyle = theme.spike;
		ctx.beginPath();
		const teeth = 8;
		for (let i = 0; i < teeth * 2; i++) {
			const ang = (i * Math.PI) / teeth;
			const rad = i % 2 === 0 ? r : r * 0.68;
			const px = Math.cos(ang) * rad;
			const py = Math.sin(ang) * rad;
			if (i === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.fill();
		ctx.fillStyle = theme.corridorBg;
		ctx.beginPath();
		ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
		return;
	}
	if (o.type === 'block') {
		ctx.fillStyle = theme.blockFill;
		ctx.fillRect(x, y - (o.h ?? 1) * tile, (o.w ?? 1) * tile, (o.h ?? 1) * tile);
		ctx.strokeStyle = theme.blockStroke;
		ctx.lineWidth = 1;
		ctx.strokeRect(x, y - (o.h ?? 1) * tile, (o.w ?? 1) * tile, (o.h ?? 1) * tile);
		return;
	}
	if (o.type === 'spike' || o.type === 'spike_down') {
		const base = o.type === 'spike' ? y : y - tile;
		ctx.fillStyle = theme.spike;
		ctx.beginPath();
		ctx.moveTo(x, base);
		ctx.lineTo(x + tile * 0.5, base + (o.type === 'spike' ? -1 : 1) * tile);
		ctx.lineTo(x + tile, base);
		ctx.fill();
		return;
	}
	ctx.globalAlpha = used ? 0.28 : 1;
	const isWarm = o.type === 'ring' || o.type === 'pad';
	const isFlip = o.type === 'ring_flip' || o.type === 'pad_flip';
	ctx.strokeStyle = isWarm
		? night
			? '#f5cc86'
			: '#954b16'
		: isFlip
			? night
				? '#8cb4e6'
				: '#255387'
			: night
				? '#9adaca'
				: '#146351';
	ctx.lineWidth = Math.max(2, tile * 0.075);
	ctx.beginPath();
	if (o.type === 'ring' || o.type === 'ring_flip') {
		ctx.arc(x + tile * 0.5, y - tile * 0.5, tile * 0.36, 0, Math.PI * 2);
		if (o.type === 'ring_flip') {
			ctx.moveTo(x + tile * 0.34, y - tile * 0.5);
			ctx.lineTo(x + tile * 0.5, y - tile * 0.68);
			ctx.lineTo(x + tile * 0.66, y - tile * 0.5);
		}
	} else if (o.type === 'pad' || o.type === 'pad_flip') {
		ctx.roundRect(x, y - tile * 0.25, tile, tile * 0.25, 3);
	} else {
		const ph = (o.h ?? 2.6) * tile;
		ctx.roundRect(x + tile * 0.1, y - ph, tile * 0.75, ph, tile * 0.32);
		const mid = y - ph * 0.5;
		if (o.type === 'portal_glide') {
			ctx.moveTo(x + tile * 0.24, mid + tile * 0.14);
			ctx.lineTo(x + tile * 0.7, mid);
			ctx.lineTo(x + tile * 0.24, mid - tile * 0.14);
		} else if (o.type === 'portal_cube') {
			ctx.rect(x + tile * 0.3, mid - tile * 0.18, tile * 0.36, tile * 0.36);
		} else {
			const dir = o.type === 'portal_up' ? -1 : 1;
			ctx.moveTo(x + tile * 0.26, mid);
			ctx.lineTo(x + tile * 0.48, mid + dir * tile * 0.28);
			ctx.lineTo(x + tile * 0.7, mid);
		}
	}
	ctx.stroke();
	ctx.globalAlpha = 1;
}

export function drawField(
	ctx: CanvasRenderingContext2D,
	run: DashRun,
	view: FieldView,
	width: number,
	height: number,
	color: string,
	night: boolean,
	calm: boolean
) {
	if (width <= 0 || height <= 0) return;
	const tile = Math.min(height / 9, width / 11);
	const floor = (height + CEILING * tile) / 2;
	const anchor = width * 0.22;
	const viewX = view.x - anchor / tile;
	const beat = (view.elapsed * run.stage.bpm) / 60;
	const theme = getDashTheme(run.stage.theme, night);
	ctx.fillStyle = theme.outerBg;
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = theme.corridorBg;
	ctx.fillRect(0, floor - CEILING * tile, width, CEILING * tile);
	paintHorizon(ctx, width, floor, tile, calm ? 0 : view.x, night, run.stage.theme, theme.horizon);
	ctx.fillStyle = theme.grid;
	ctx.globalAlpha = 0.24;
	for (let line = Math.ceil(viewX / 4) * 4; line < viewX + width / tile; line += 4) {
		ctx.fillRect((line - viewX) * tile, floor - CEILING * tile, 1, CEILING * tile);
	}
	ctx.globalAlpha = 1;
	ctx.fillStyle = theme.rail;
	if (!calm) {
		ctx.globalAlpha = 0.28 * Math.max(0, 1 - (beat % 1) * 4);
		ctx.fillRect(0, floor, width, 0.2 * tile);
		ctx.globalAlpha = 1;
	}
	ctx.fillRect(0, floor, width, 2);
	ctx.fillRect(0, floor - CEILING * tile, width, 2);
	ctx.lineWidth = 1;
	for (let index = view.firstVisible(viewX); index < view.ids.length; index++) {
		const i = view.ids[index];
		const obstacle = run.stage.obstacles[i];
		const x = (obstacle.x - viewX) * tile;
		if (x > width + tile) break;
		if (x < -tile * (obstacle.w ?? 1)) continue;
		paintObstacle(ctx, obstacle, x, floor, tile, run.used[i] === 1, night, view.elapsed, theme);
	}
	const marker = (view.markerX - viewX) * tile;
	if (marker >= 0 && marker < width) {
		ctx.fillStyle = night ? '#d5dbea' : '#343954';
		ctx.globalAlpha = 0.7;
		for (let y = floor - CEILING * tile; y < floor; y += 10) ctx.fillRect(marker, y, 2, 5);
		ctx.font = '600 12px system-ui';
		ctx.fillText(view.markerLabel, Math.min(width - 72, marker + 5), floor - CEILING * tile + 16);
		ctx.globalAlpha = 1;
	}
	const cpMarker = (view.checkpointX - viewX) * tile;
	if (cpMarker >= 0 && cpMarker < width) {
		ctx.fillStyle = night ? '#9adaca' : '#146351';
		ctx.globalAlpha = 0.78;
		ctx.fillRect(cpMarker, floor - CEILING * tile, 2, CEILING * tile);
		ctx.beginPath();
		ctx.moveTo(cpMarker + 2, floor - CEILING * tile + 8);
		ctx.lineTo(cpMarker + 14, floor - CEILING * tile + 14);
		ctx.lineTo(cpMarker + 2, floor - CEILING * tile + 20);
		ctx.fill();
		ctx.globalAlpha = 1;
	}
	const finish = (run.stage.length - viewX) * tile;
	if (finish <= width) {
		ctx.fillStyle = night ? '#9ad6bc' : '#22614b';
		ctx.fillRect(finish, floor - CEILING * tile, 3, CEILING * tile);
	}
	if (!calm) {
		view.effects.paint(ctx, viewX, floor, tile, night ? color : '#3f4b75');
		if (run.status === 'crashed') return;
	}
	ctx.save();
	ctx.translate(anchor + tile * 0.5, floor - (view.y + 0.5) * tile);
	ctx.fillStyle = run.status === 'crashed' ? '#ef9a93' : color;
	ctx.strokeStyle = '#293043';
	ctx.lineWidth = 1.5;
	if (run.mode === 'glide') {
		if (!calm) ctx.rotate(Math.max(-0.45, Math.min(0.45, -run.vy * 0.035)));
		ctx.beginPath();
		ctx.moveTo(tile * 0.48, 0);
		ctx.lineTo(-tile * 0.36, -tile * 0.34);
		ctx.lineTo(-tile * 0.2, 0);
		ctx.lineTo(-tile * 0.36, tile * 0.34);
		ctx.fill();
		ctx.stroke();
	} else {
		if (!calm && !run.grounded) ctx.rotate(beat * 3 * run.gravity);
		ctx.beginPath();
		ctx.roundRect(-tile * 0.43, -tile * 0.43, tile * 0.86, tile * 0.86, tile * 0.12);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#293043';
		ctx.fillRect(-tile * 0.23, -tile * 0.22, tile * 0.11, tile * 0.15);
		ctx.fillRect(tile * 0.12, -tile * 0.22, tile * 0.11, tile * 0.15);
	}
	ctx.restore();
}
