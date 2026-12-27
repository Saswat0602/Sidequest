import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Texture } from 'pixi.js';
import type { SwTrailStyleId } from '#lib/games/space-waves/progression/types.js';

const TEX_W = 128;
const TEX_H = 32;

const RAINBOW_STOPS = ['#ef4444', '#f59e0b', '#fde047', '#22c55e', '#38bdf8', '#a855f7'];

function fillPrimarySpan(
	ctx: CanvasRenderingContext2D,
	w: number,
	h: number,
	stops?: readonly string[]
): string | CanvasGradient {
	if (stops && stops.length >= 2) {
		const grad = ctx.createLinearGradient(0, 0, w, 0);
		const last = stops.length - 1;
		for (let i = 0; i < stops.length; i += 1) {
			grad.addColorStop(i / last, stops[i]);
		}
		return grad;
	}
	return '#ffffff';
}

function drawVerticalGradient(
	ctx: CanvasRenderingContext2D,
	w: number,
	h: number,
	stops: readonly string[]
): void {
	const grad = ctx.createLinearGradient(0, 0, 0, h);
	const last = stops.length - 1;
	for (let i = 0; i < stops.length; i += 1) {
		grad.addColorStop(i / last, stops[i]);
	}
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, w, h);
}

/**
 * Draws one seamless horizontally tileable segment of any Space Waves trail style.
 * Shared across the PixiJS v8 ribbon texture baker, live preview, and shop swatches.
 */
export function drawTrailPattern(
	ctx: CanvasRenderingContext2D,
	style: SwTrailStyleId,
	w: number,
	h: number,
	colorOverride?: string,
	gradientStops?: readonly string[]
): void {
	ctx.clearRect(0, 0, w, h);
	const mid = h * 0.5;
	const stops = style === 'prism' ? RAINBOW_STOPS : gradientStops;
	const strokeOrFill =
		style === 'prism'
			? null
			: stops && stops.length >= 2
				? fillPrimarySpan(ctx, w, h, stops)
				: (colorOverride ?? '#ffffff');

	switch (style) {
		case 'solid': {
			ctx.fillStyle = strokeOrFill ?? '#ffffff';
			ctx.fillRect(0, h * 0.14, w, h * 0.72);
			ctx.fillStyle = 'rgba(255,255,255,0.45)';
			ctx.fillRect(0, h * 0.34, w, h * 0.32);
			break;
		}
		case 'fade': {
			const grad = ctx.createLinearGradient(0, 0, 0, h);
			grad.addColorStop(0, 'rgba(255,255,255,0)');
			grad.addColorStop(0.25, 'rgba(255,255,255,0.42)');
			grad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
			grad.addColorStop(0.75, 'rgba(255,255,255,0.42)');
			grad.addColorStop(1, 'rgba(255,255,255,0)');
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, w, h);
			if (strokeOrFill && strokeOrFill !== '#ffffff') {
				ctx.globalCompositeOperation = 'source-atop';
				ctx.fillStyle = strokeOrFill;
				ctx.fillRect(0, 0, w, h);
				ctx.globalCompositeOperation = 'source-over';
			}
			break;
		}
		case 'dashed': {
			ctx.fillStyle = strokeOrFill ?? '#ffffff';
			for (let x = 6; x < w; x += 32) {
				ctx.beginPath();
				ctx.roundRect(x, h * 0.24, 18, h * 0.52, h * 0.2);
				ctx.fill();
			}
			break;
		}
		case 'double': {
			ctx.fillStyle = strokeOrFill ?? '#ffffff';
			ctx.fillRect(0, h * 0.12, w, h * 0.22);
			ctx.fillRect(0, h * 0.66, w, h * 0.22);
			ctx.fillStyle = 'rgba(255,255,255,0.38)';
			ctx.fillRect(0, h * 0.44, w, h * 0.12);
			break;
		}
		case 'neon': {
			const outer = ctx.createLinearGradient(0, 0, 0, h);
			outer.addColorStop(0, 'rgba(255,255,255,0)');
			outer.addColorStop(0.3, 'rgba(255,255,255,0.55)');
			outer.addColorStop(0.5, 'rgba(255,255,255,1)');
			outer.addColorStop(0.7, 'rgba(255,255,255,0.55)');
			outer.addColorStop(1, 'rgba(255,255,255,0)');
			ctx.fillStyle = outer;
			ctx.fillRect(0, 0, w, h);
			if (strokeOrFill && strokeOrFill !== '#ffffff') {
				ctx.globalCompositeOperation = 'source-atop';
				ctx.fillStyle = strokeOrFill;
				ctx.fillRect(0, 0, w, h);
				ctx.globalCompositeOperation = 'source-over';
			}
			ctx.fillStyle = 'rgba(255,255,255,0.88)';
			ctx.fillRect(0, h * 0.38, w, h * 0.24);
			break;
		}
		case 'chain': {
			ctx.strokeStyle = strokeOrFill ?? '#ffffff';
			ctx.lineWidth = Math.max(2, h * 0.13);
			for (let x = 0; x < w; x += 32) {
				ctx.beginPath();
				ctx.ellipse(x + 16, mid, 14, h * 0.28, 0, 0, Math.PI * 2);
				ctx.stroke();
			}
			break;
		}
		case 'zigzag': {
			ctx.strokeStyle = strokeOrFill ?? '#ffffff';
			ctx.lineWidth = Math.max(2.5, h * 0.18);
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(0, mid);
			for (let x = 0; x < w; x += 32) {
				ctx.lineTo(x + 8, h * 0.18);
				ctx.lineTo(x + 24, h * 0.82);
				ctx.lineTo(x + 32, mid);
			}
			ctx.stroke();
			break;
		}
		case 'dots': {
			ctx.fillStyle = strokeOrFill ?? '#ffffff';
			const r = h * 0.27;
			for (let x = 16; x < w; x += 32) {
				ctx.beginPath();
				ctx.arc(x, mid, r, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.fillStyle = 'rgba(255,255,255,0.55)';
			for (let x = 16; x < w; x += 32) {
				ctx.beginPath();
				ctx.arc(x, mid, r * 0.45, 0, Math.PI * 2);
				ctx.fill();
			}
			break;
		}
		case 'cross': {
			ctx.strokeStyle = strokeOrFill ?? '#ffffff';
			ctx.lineWidth = Math.max(2.4, h * 0.15);
			ctx.lineCap = 'round';
			for (let x = 16; x < w; x += 32) {
				ctx.beginPath();
				ctx.moveTo(x - 9, h * 0.2);
				ctx.lineTo(x + 9, h * 0.8);
				ctx.moveTo(x + 9, h * 0.2);
				ctx.lineTo(x - 9, h * 0.8);
				ctx.stroke();
			}
			break;
		}
		case 'plasma': {
			const g = ctx.createLinearGradient(0, 0, 0, h);
			g.addColorStop(0, 'rgba(255,255,255,0)');
			g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
			g.addColorStop(0.5, 'rgba(255,255,255,1)');
			g.addColorStop(0.72, 'rgba(255,255,255,0.65)');
			g.addColorStop(1, 'rgba(255,255,255,0)');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			ctx.strokeStyle = '#ffffff';
			ctx.lineWidth = Math.max(1.5, h * 0.08);
			ctx.beginPath();
			for (let x = 0; x <= w; x += 8) {
				const wave = Math.sin((x / w) * Math.PI * 4) * h * 0.22;
				if (x === 0) ctx.moveTo(x, mid + wave);
				else ctx.lineTo(x, mid + wave);
			}
			ctx.stroke();
			if (strokeOrFill && strokeOrFill !== '#ffffff') {
				ctx.globalCompositeOperation = 'source-atop';
				ctx.fillStyle = strokeOrFill;
				ctx.globalAlpha = 0.7;
				ctx.fillRect(0, 0, w, h);
				ctx.globalAlpha = 1;
				ctx.globalCompositeOperation = 'source-over';
			}
			break;
		}
		case 'tapered': {
			ctx.fillStyle = strokeOrFill ?? '#ffffff';
			ctx.fillRect(0, h * 0.16, w, h * 0.68);
			ctx.fillStyle = 'rgba(255,255,255,0.65)';
			ctx.fillRect(0, h * 0.36, w, h * 0.28);
			break;
		}
		case 'prism': {
			drawVerticalGradient(ctx, w, h, RAINBOW_STOPS);
			break;
		}
	}
}

/**
 * Caches and tracks PixiJS v8 repeating textures for Space Waves trail styles.
 * Guarantees deterministic GPU disposal on unmount.
 */
export class TrailTextureCache {
	private readonly cache = new Map<string, Texture>();
	private destroyed = false;

	public getTexture(style: SwTrailStyleId, gradientStops?: readonly string[]): Texture {
		if (this.destroyed) return Texture.WHITE;
		const key =
			style === 'prism'
				? 'prism'
				: gradientStops && gradientStops.length >= 2
					? `${style}:${gradientStops.join(',')}`
					: style;
		const existing = this.cache.get(key);
		if (existing) return existing;

		const canvas = document.createElement('canvas');
		canvas.width = TEX_W;
		canvas.height = TEX_H;
		const ctx = canvas.getContext('2d');
		if (!ctx) return Texture.WHITE;
		drawTrailPattern(ctx, style, TEX_W, TEX_H, undefined, gradientStops);

		const tex = Texture.from(canvas);
		tex.source.addressMode = 'repeat';
		trackTexture(tex.source);
		this.cache.set(key, tex);
		return tex;
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		for (const tex of this.cache.values()) {
			tex.destroy(true);
		}
		this.cache.clear();
	}
}
