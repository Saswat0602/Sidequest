import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Texture } from 'pixi.js';
import type { ThemePalette } from '#lib/games/space-waves/game/types.js';
import { hexToCss } from '#lib/games/space-waves/renderer/theme-palettes.js';

function mixHex(a: number, b: number, t: number): number {
	const ar = (a >> 16) & 0xff;
	const ag = (a >> 8) & 0xff;
	const ab = a & 0xff;
	const br = (b >> 16) & 0xff;
	const bg = (b >> 8) & 0xff;
	const bb = b & 0xff;
	const r = Math.round(ar + (br - ar) * t);
	const g = Math.round(ag + (bg - ag) * t);
	const bl = Math.round(ab + (bb - ab) * t);
	return (r << 16) | (g << 8) | bl;
}

function drawHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
	ctx.beginPath();
	for (let i = 0; i < 6; i += 1) {
		const angle = (Math.PI / 3) * i;
		const px = cx + Math.cos(angle) * r;
		const py = cy + Math.sin(angle) * r;
		if (i === 0) ctx.moveTo(px, py);
		else ctx.lineTo(px, py);
	}
	ctx.closePath();
}

/**
 * Bakes a seamless repeating hexagonal tile texture tinted to the active world palette.
 * Used with PixiJS v8 `textureSpace: 'global'` so adjacent blocks & 45° slopes join seamlessly.
 */
export function createHexPatternTexture(theme: ThemePalette): Texture {
	const W = 96;
	const H = 84;
	const canvas = document.createElement('canvas');
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.fillStyle = hexToCss(mixHex(theme.wallFill, 0x000000, 0.35));
		ctx.fillRect(0, 0, W, H);

		const r = 16;
		const dx = r * 1.5;
		const dy = r * Math.sqrt(3);
		const strokeCol = hexToCss(mixHex(theme.wallFill, 0x000000, 0.58));
		const shades = [
			mixHex(theme.wallFill, theme.wallStroke, 0.14),
			mixHex(theme.wallFill, theme.wallStroke, 0.06),
			mixHex(theme.wallFill, 0x000000, 0.18),
			mixHex(theme.wallFill, theme.wallStroke, 0.22)
		];

		for (let col = -1; col <= 5; col += 1) {
			for (let row = -1; row <= 4; row += 1) {
				const cx = col * dx;
				const cy = row * dy + (col & 1 ? dy * 0.5 : 0);
				const hash = Math.abs(col * 7 + row * 13) % shades.length;
				drawHex(ctx, cx, cy, r - 1.2);
				ctx.fillStyle = hexToCss(shades[hash]);
				ctx.fill();
				ctx.lineWidth = 1.6;
				ctx.strokeStyle = strokeCol;
				ctx.stroke();

				// Subtle upper facet highlight matching honeycomb arcade walls
				drawHex(ctx, cx, cy - 0.8, r - 4.2);
				ctx.strokeStyle = 'rgba(255,255,255,0.06)';
				ctx.lineWidth = 1;
				ctx.stroke();
			}
		}
	}

	const tex = Texture.from(canvas);
	tex.source.addressMode = 'repeat';
	trackTexture(tex.source);
	return tex;
}
