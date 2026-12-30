import { FieldEffects, paintHorizon } from './field-effects.js';
import { CEILING, type DashRun } from '../game/run.js';
import type { Obstacle } from '../game/stages.js';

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

function paintObstacle(
	ctx: CanvasRenderingContext2D,
	o: Obstacle,
	x: number,
	floor: number,
	tile: number,
	used: boolean,
	night: boolean
) {
	const y = floor - o.y * tile;
	if (o.type === 'speed_fast' || o.type === 'speed_normal') {
		const fast = o.type === 'speed_fast';
		ctx.globalAlpha = used ? 0.25 : 0.9;
		ctx.strokeStyle = fast ? (night ? '#f5cc86' : '#954b16') : night ? '#a7b0d5' : '#3f4b75';
		ctx.lineWidth = tile * 0.08;
		ctx.beginPath();
		for (let row = 0; row < CEILING; row++) {
			const top = floor - (row + 0.8) * tile;
			for (let k = 0; k < (fast ? 2 : 1); k++) {
				const left = x + (0.15 + k * 0.43) * tile;
				ctx.moveTo(left, top);
				ctx.lineTo(left + tile * 0.28, top + tile * 0.3);
				ctx.lineTo(left, top + tile * 0.6);
			}
		}
		ctx.stroke();
		ctx.globalAlpha = 1;
	} else if (o.type === 'block') {
		ctx.fillStyle = '#4d5984';
		ctx.fillRect(x, y - (o.h ?? 1) * tile, (o.w ?? 1) * tile, (o.h ?? 1) * tile);
		ctx.strokeStyle = '#a7b0d5';
		ctx.lineWidth = 1;
		ctx.strokeRect(x, y - (o.h ?? 1) * tile, (o.w ?? 1) * tile, (o.h ?? 1) * tile);
	} else if (o.type === 'spike' || o.type === 'spike_down') {
		const base = o.type === 'spike' ? y : y - tile;
		ctx.fillStyle = night ? '#ee9c96' : '#a83b37';
		ctx.beginPath();
		ctx.moveTo(x, base);
		ctx.lineTo(x + tile * 0.5, base + (o.type === 'spike' ? -1 : 1) * tile);
		ctx.lineTo(x + tile, base);
		ctx.fill();
	} else {
		ctx.globalAlpha = used ? 0.28 : 1;
		ctx.strokeStyle =
			o.type === 'ring' || o.type === 'pad'
				? night
					? '#f5cc86'
					: '#954b16'
				: night
					? '#9adaca'
					: '#146351';
		ctx.lineWidth = Math.max(2, tile * 0.075);
		ctx.beginPath();
		if (o.type === 'ring') ctx.arc(x + tile * 0.5, y - tile * 0.5, tile * 0.36, 0, Math.PI * 2);
		else if (o.type === 'pad') ctx.roundRect(x, y - tile * 0.25, tile, tile * 0.25, 3);
		else {
			ctx.roundRect(x + tile * 0.1, y - tile * 2.6, tile * 0.75, tile * 2.6, tile * 0.32);
			const mid = y - 1.3 * tile;
			const dir = o.type === 'portal_up' ? -1 : 1;
			ctx.moveTo(x + tile * 0.26, mid);
			ctx.lineTo(x + tile * 0.48, mid + dir * tile * 0.28);
			ctx.lineTo(x + tile * 0.7, mid);
		}
		ctx.stroke();
		ctx.globalAlpha = 1;
	}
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
	ctx.fillStyle = night ? '#171822' : '#e3e5eb';
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = night ? '#202433' : '#f5f5f2';
	ctx.fillRect(0, floor - CEILING * tile, width, CEILING * tile);
	paintHorizon(ctx, width, floor, tile, calm ? 0 : view.x, night);
	ctx.fillStyle = '#8594bf';
	ctx.globalAlpha = 0.24;
	for (let line = Math.ceil(viewX / 4) * 4; line < viewX + width / tile; line += 4) {
		ctx.fillRect((line - viewX) * tile, floor - CEILING * tile, 1, CEILING * tile);
	}
	ctx.globalAlpha = 1;
	ctx.fillStyle = night ? '#9cadd8' : '#3f4b75';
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
		paintObstacle(ctx, obstacle, x, floor, tile, run.used[i] === 1, night);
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
	if (!calm && !run.grounded) ctx.rotate(beat * 3 * run.gravity);
	ctx.fillStyle = run.status === 'crashed' ? '#ef9a93' : color;
	ctx.beginPath();
	ctx.roundRect(-tile * 0.43, -tile * 0.43, tile * 0.86, tile * 0.86, tile * 0.12);
	ctx.fill();
	ctx.strokeStyle = '#293043';
	ctx.lineWidth = 1.5;
	ctx.stroke();
	ctx.fillStyle = '#293043';
	ctx.fillRect(-tile * 0.23, -tile * 0.22, tile * 0.11, tile * 0.15);
	ctx.fillRect(tile * 0.12, -tile * 0.22, tile * 0.11, tile * 0.15);
	ctx.restore();
}
