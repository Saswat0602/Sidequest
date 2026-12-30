import type { DashRun } from '../game/run.js';
import type { StageThemeId } from '../game/stages.js';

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
		if (
			!crash &&
			!landed &&
			run.effect !== 'jump' &&
			run.effect !== 'bounce' &&
			run.effect !== 'coin'
		)
			return;
		this.lastBurstTick = run.tick;
		const count = crash ? 20 : run.effect === 'coin' ? 8 : 6;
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
	night: boolean,
	theme: StageThemeId = 'studio',
	color?: string
) {
	if (width <= 0 || tile <= 0) return;
	const fill = color ?? (night ? '#8191b5' : '#6679a0');
	ctx.fillStyle = fill;
	ctx.strokeStyle = fill;
	for (let layer = 0; layer < 2; layer++) {
		const offset = scroll * (layer === 0 ? 0.12 : 0.27);
		const spacing =
			theme === 'studio'
				? layer === 0
					? 1.7
					: 1.05
				: theme === 'sage-metro'
					? 2.8
					: layer === 0
						? 2.6
						: 1.9;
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
			if (theme === 'sunset-grid') {
				const w = spacing * tile;
				ctx.moveTo(x, floor);
				ctx.lineTo(x + w * 0.2, top);
				ctx.lineTo(x + w * 0.78, top);
				ctx.lineTo(x + w, floor);
			} else if (theme === 'cobalt-vault') {
				const cx = x + spacing * tile * 0.5;
				ctx.moveTo(cx + tile * 1.1, floor - 2.6 * tile);
				ctx.arc(cx, floor - 2.6 * tile, tile * 1.1, 0, Math.PI * 2);
				ctx.rect(cx - tile * 0.1, floor - 7 * tile, tile * 0.2, 7 * tile);
			} else if (theme === 'sage-metro') {
				const w = spacing * tile;
				ctx.rect(x, floor - 3.6 * tile, tile * 0.34, 3.6 * tile);
				ctx.moveTo(x + tile * 0.34, floor - 2.2 * tile);
				ctx.arc(x + w * 0.5, floor - 2.2 * tile, w * 0.42, Math.PI, 0);
			} else if (theme === 'ochre-foundry') {
				const w = spacing * tile;
				ctx.rect(x, floor - 5.2 * tile, tile * 0.18, 5.2 * tile);
				ctx.moveTo(x + tile * 0.18, floor - 4.8 * tile);
				ctx.lineTo(x + w, floor - 1.2 * tile);
				ctx.rect(x + w * 0.45, top - tile * 0.5, tile * 0.42, h * tile + tile * 0.5);
			} else if (theme === 'carbon-overdrive') {
				const w = spacing * tile;
				ctx.moveTo(x, floor);
				ctx.lineTo(x + w * 0.55, floor - 6.8 * tile);
				ctx.lineTo(x + w * 0.72, floor - 6.8 * tile);
				ctx.lineTo(x + w * 0.17, floor);
			} else {
				ctx.rect(x, top, spacing * tile + 1, h * tile);
				if (column % 3 === 0) ctx.rect(x + tile * 0.2, top - tile * 0.35, tile * 0.48, tile * 0.36);
			}
		}
		if (theme === 'ochre-foundry' || theme === 'sage-metro') {
			ctx.lineWidth = Math.max(1.5, tile * 0.04);
			ctx.stroke();
		} else {
			ctx.fill();
		}
	}
	ctx.globalAlpha = 1;
}
