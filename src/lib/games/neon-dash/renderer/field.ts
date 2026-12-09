import { CEILING, type DashRun } from '../game/run.js';
import type { Obstacle } from '../game/stages.js';

function paintObstacle(
	ctx: CanvasRenderingContext2D,
	o: Obstacle,
	x: number,
	floor: number,
	tile: number,
	used: boolean
) {
	const y = floor - o.y * tile;
	if (o.type === 'block') {
		ctx.fillStyle = '#4d5984';
		ctx.fillRect(x, y - (o.h ?? 1) * tile, (o.w ?? 1) * tile, (o.h ?? 1) * tile);
		ctx.strokeStyle = '#a7b0d5';
		ctx.strokeRect(x, y - (o.h ?? 1) * tile, (o.w ?? 1) * tile, (o.h ?? 1) * tile);
	} else if (o.type === 'spike' || o.type === 'spike_down') {
		const base = o.type === 'spike' ? y : y - tile;
		ctx.fillStyle = '#ee9c96';
		ctx.beginPath();
		ctx.moveTo(x, base);
		ctx.lineTo(x + tile * 0.5, base + (o.type === 'spike' ? -1 : 1) * tile);
		ctx.lineTo(x + tile, base);
		ctx.fill();
	} else {
		ctx.globalAlpha = used ? 0.28 : 1;
		ctx.strokeStyle = o.type === 'ring' || o.type === 'pad' ? '#f5cc86' : '#9adaca';
		ctx.lineWidth = Math.max(2, tile * 0.075);
		ctx.beginPath();
		if (o.type === 'ring') ctx.arc(x + tile * 0.5, y - tile * 0.5, tile * 0.36, 0, Math.PI * 2);
		else if (o.type === 'pad') ctx.roundRect(x, y - tile * 0.25, tile, tile * 0.25, 3);
		else ctx.roundRect(x + tile * 0.1, y - tile * 2.6, tile * 0.75, tile * 2.6, tile * 0.32);
		ctx.stroke();
		ctx.globalAlpha = 1;
	}
}

export function drawField(
	ctx: CanvasRenderingContext2D,
	run: DashRun,
	width: number,
	height: number,
	color: string,
	night: boolean,
	calm: boolean
) {
	const tile = Math.min(height / 9, width / 11);
	const floor = (height + CEILING * tile) / 2;
	const anchor = width * 0.22;
	const viewX = run.x - anchor / tile;
	const beat = (run.elapsed * run.stage.bpm) / 60;
	ctx.fillStyle = night ? '#171822' : '#272b3b';
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = night ? '#202433' : '#30364a';
	ctx.fillRect(0, floor - CEILING * tile, width, CEILING * tile);
	ctx.fillStyle = '#8594bf';
	ctx.globalAlpha = 0.24;
	for (let line = Math.ceil(viewX / 4) * 4; line < viewX + width / tile; line += 4) {
		ctx.fillRect((line - viewX) * tile, floor - CEILING * tile, 1, CEILING * tile);
	}
	ctx.globalAlpha = 1;
	ctx.fillStyle = '#9cadd8';
	ctx.fillRect(0, floor, width, 2);
	ctx.fillRect(0, floor - CEILING * tile, width, 2);
	ctx.lineWidth = 1;
	for (let i = 0; i < run.stage.obstacles.length; i++) {
		const obstacle = run.stage.obstacles[i];
		const x = (obstacle.x - viewX) * tile;
		if (x > width + tile || x < -tile * (obstacle.w ?? 1)) continue;
		paintObstacle(ctx, obstacle, x, floor, tile, run.used[i] === 1);
	}
	const finish = (run.stage.length - viewX) * tile;
	if (finish <= width) {
		ctx.fillStyle = '#9ad6bc';
		ctx.fillRect(finish, floor - CEILING * tile, 3, CEILING * tile);
	}
	ctx.save();
	ctx.translate(anchor + tile * 0.5, floor - (run.y + 0.5) * tile);
	if (!calm && !run.grounded) ctx.rotate(beat * 3 * run.gravity);
	ctx.fillStyle = run.status === 'crashed' ? '#ef9a93' : color;
	ctx.beginPath();
	ctx.roundRect(-tile * 0.43, -tile * 0.43, tile * 0.86, tile * 0.86, tile * 0.12);
	ctx.fill();
	ctx.fillStyle = '#293043';
	ctx.fillRect(-tile * 0.23, -tile * 0.22, tile * 0.11, tile * 0.15);
	ctx.fillRect(tile * 0.12, -tile * 0.22, tile * 0.11, tile * 0.15);
	ctx.restore();
}
