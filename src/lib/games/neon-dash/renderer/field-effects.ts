import type { DashRun } from '../game/run.js';

export class FieldEffects {
	private cursor = 0;
	private lastBurstTick = -1;
	private readonly fragments = Array.from({ length: 32 }, () => ({
		x: 0,
		y: 0,
		vx: 0,
		vy: 0,
		life: 0,
		size: 0
	}));

	step(run: DashRun, dt: number, landed: boolean, calm: boolean) {
		for (let i = 0; i < this.fragments.length; i++) {
			const f = this.fragments[i];
			if (calm) f.life = 0;
			if (f.life <= 0) continue;
			f.life -= dt;
			f.x += dt * f.vx;
			f.y += dt * f.vy;
			f.vy -= dt * 22 * run.gravity;
		}
		if (calm || this.lastBurstTick === run.tick) return;
		const crash = run.effect === 'crash';
		if (!crash && !landed && run.effect !== 'jump' && run.effect !== 'bounce') return;
		this.lastBurstTick = run.tick;
		const count = crash ? 20 : 6;
		for (let i = 0; i < count; i++) {
			const f = this.fragments[this.cursor];
			this.cursor = (this.cursor + 1) % this.fragments.length;
			const angle = i * 2.4;
			const speed = 4 + (i % 5);
			f.life = crash ? 0.22 : 0.16;
			f.size = crash ? 0.09 + 0.035 * (i % 4) : 0.075;
			f.x = run.x + 0.5;
			f.y = run.y + 0.5 - (crash ? 0 : 0.48 * run.gravity);
			f.vx = crash ? Math.cos(angle) * speed : -i * 0.45;
			f.vy = crash ? Math.sin(angle) * speed : run.gravity * (1 + (i % 3));
		}
	}

	paint(ctx: CanvasRenderingContext2D, viewX: number, floor: number, tile: number, color: string) {
		ctx.fillStyle = color;
		for (let i = 0; i < this.fragments.length; i++) {
			const f = this.fragments[i];
			if (f.life <= 0) continue;
			ctx.globalAlpha = Math.min(1, f.life * 6);
			const size = f.size * tile;
			ctx.fillRect((f.x - viewX) * tile, floor - f.y * tile, size, size);
		}
		ctx.globalAlpha = 1;
	}
}

export function paintHorizon(
	ctx: CanvasRenderingContext2D,
	width: number,
	floor: number,
	tile: number,
	scroll: number,
	night: boolean
) {
	if (width <= 0 || tile <= 0) return;
	for (let layer = 0; layer < 2; layer++) {
		const offset = scroll * (layer === 0 ? 0.12 : 0.27);
		const spacing = layer === 0 ? 1.7 : 1.05;
		ctx.fillStyle = night ? '#8191b5' : '#6679a0';
		ctx.globalAlpha = layer === 0 ? 0.1 : 0.16;
		ctx.beginPath();
		for (
			let column = Math.floor(offset / spacing) - 1;
			column * spacing < offset + width / tile;
			column++
		) {
			const x = (column * spacing - offset) * tile;
			const h = (layer === 0 ? 2.2 : 0.8) + Math.abs((column * 17 + layer * 7) % 11) * 0.15;
			const top = floor - h * tile;
			ctx.rect(x, top, spacing * tile + 1, h * tile);
			if (column % 3 === 0) ctx.rect(x + tile * 0.2, top - tile * 0.35, tile * 0.48, tile * 0.36);
		}
		ctx.fill();
	}
	ctx.globalAlpha = 1;
}
