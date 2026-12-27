import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import {
	createSwSpriteDataUri,
	SW_GAMEPLAY_SPRITE_KEYS,
	SW_SVG_DEFS,
	type SwSpriteKey
} from '#lib/games/space-waves/renderer/svg-defs.js';

export interface SwTextureBank {
	readonly sprites: Record<SwSpriteKey, Texture>;
	readonly glowRadial: Texture;
	readonly glowLinear: Texture;
	readonly whitePixel: Texture;
	readonly sparkDot: Texture;
	readonly source: TextureSource;
	readonly destroy: () => void;
}

interface PackEntry {
	readonly id: string;
	readonly w: number;
	readonly h: number;
	readonly draw: (
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		w: number,
		h: number
	) => void;
}

interface PlacedEntry extends PackEntry {
	readonly x: number;
	readonly y: number;
}

const ATLAS_PAD = 4;
const ATLAS_MAX_W = 1024;

function parseSvgSize(svg: string): { w: number; h: number } {
	const wMatch = /\bwidth="(\d+(?:\.\d+)?)"/.exec(svg);
	const hMatch = /\bheight="(\d+(?:\.\d+)?)"/.exec(svg);
	const w = wMatch ? Math.round(Number(wMatch[1])) : 64;
	const h = hMatch ? Math.round(Number(hMatch[1])) : 64;
	return { w: Math.max(8, w), h: Math.max(8, h) };
}

function loadSvgImage(key: SwSpriteKey, signal: AbortSignal): Promise<HTMLImageElement | null> {
	return new Promise((resolve) => {
		if (signal.aborted) {
			resolve(null);
			return;
		}
		const img = new Image();
		img.decoding = 'async';
		const cleanup = () => {
			img.onload = null;
			img.onerror = null;
			signal.removeEventListener('abort', onAbort);
		};
		const onAbort = () => {
			cleanup();
			resolve(null);
		};
		img.onload = () => {
			cleanup();
			resolve(img);
		};
		img.onerror = () => {
			cleanup();
			resolve(null);
		};
		signal.addEventListener('abort', onAbort, { once: true });
		img.src = createSwSpriteDataUri(key);
	});
}

function drawRadialGlow(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number
): void {
	const cx = x + w * 0.5;
	const cy = y + h * 0.5;
	const r = w * 0.5;
	const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
	grad.addColorStop(0, 'rgba(255,255,255,0.92)');
	grad.addColorStop(0.28, 'rgba(255,255,255,0.48)');
	grad.addColorStop(0.65, 'rgba(255,255,255,0.12)');
	grad.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = grad;
	ctx.fillRect(x, y, w, h);
}

function drawLinearGlow(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number
): void {
	const grad = ctx.createLinearGradient(x, y, x, y + h);
	grad.addColorStop(0, 'rgba(255,255,255,0)');
	grad.addColorStop(0.5, 'rgba(255,255,255,0.85)');
	grad.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = grad;
	ctx.fillRect(x, y, w, h);
}

function drawSparkDot(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number
): void {
	const cx = x + w * 0.5;
	const cy = y + h * 0.5;
	ctx.fillStyle = '#ffffff';
	ctx.beginPath();
	ctx.arc(cx, cy, w * 0.44, 0, Math.PI * 2);
	ctx.fill();
}

function drawWhitePixel(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number
): void {
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(x, y, w, h);
}

function packEntries(entries: readonly PackEntry[]): {
	placed: PlacedEntry[];
	width: number;
	height: number;
} {
	const sorted = [...entries].sort((a, b) => b.h - a.h || b.w - a.w);
	const placed: PlacedEntry[] = [];
	let curX = ATLAS_PAD;
	let curY = ATLAS_PAD;
	let rowH = 0;
	let maxW = 0;

	for (const entry of sorted) {
		if (curX + entry.w + ATLAS_PAD > ATLAS_MAX_W && curX > ATLAS_PAD) {
			curX = ATLAS_PAD;
			curY += rowH + ATLAS_PAD;
			rowH = 0;
		}
		placed.push({ ...entry, x: curX, y: curY });
		curX += entry.w + ATLAS_PAD;
		if (curX > maxW) maxW = curX;
		if (entry.h > rowH) rowH = entry.h;
	}

	const width = Math.min(ATLAS_MAX_W, Math.max(64, maxW));
	const height = Math.max(64, curY + rowH + ATLAS_PAD);
	return { placed, width, height };
}

/**
 * Rasterizes all gameplay SVGs plus 2 soft white glow textures into a single GPU atlas
 * once at boot so gameplay emits zero vector parsing or filter passes per frame.
 */
export async function bakeSpaceWavesAtlas(signal: AbortSignal): Promise<SwTextureBank | null> {
	const loaded = await Promise.all(
		SW_GAMEPLAY_SPRITE_KEYS.map(async (key) => {
			const img = await loadSvgImage(key, signal);
			const size = parseSvgSize(SW_SVG_DEFS[key]);
			return { key, img, w: size.w, h: size.h };
		})
	);
	if (signal.aborted) return null;

	const entries: PackEntry[] = [
		{ id: '__glow_radial', w: 128, h: 128, draw: drawRadialGlow },
		{ id: '__glow_linear', w: 64, h: 64, draw: drawLinearGlow },
		{ id: '__spark_dot', w: 16, h: 16, draw: drawSparkDot },
		{ id: '__white_pixel', w: 8, h: 8, draw: drawWhitePixel }
	];

	for (const item of loaded) {
		const { key, img, w, h } = item;
		entries.push({
			id: key,
			w,
			h,
			draw: (ctx, x, y, dw, dh) => {
				if (img) {
					ctx.drawImage(img, x, y, dw, dh);
				} else {
					ctx.fillStyle = '#68c3c9';
					ctx.fillRect(x, y, dw, dh);
				}
			}
		});
	}

	const { placed, width, height } = packEntries(entries);
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) {
		throw new Error('Could not initialize 2D canvas for Space Waves texture atlas.');
	}

	for (const item of placed) {
		item.draw(ctx, item.x, item.y, item.w, item.h);
	}

	const base = Texture.from(canvas);
	trackTexture(base.source);

	const frames = new Map<string, Texture>();
	const ownedTextures: Texture[] = [base];
	for (const item of placed) {
		const tex = new Texture({
			source: base.source,
			frame: new Rectangle(item.x, item.y, item.w, item.h)
		});
		frames.set(item.id, tex);
		ownedTextures.push(tex);
	}

	const whitePixel = frames.get('__white_pixel') ?? Texture.WHITE;
	const glowRadial = frames.get('__glow_radial') ?? whitePixel;
	const glowLinear = frames.get('__glow_linear') ?? whitePixel;
	const sparkDot = frames.get('__spark_dot') ?? whitePixel;

	const sprites = {} as Record<SwSpriteKey, Texture>;
	for (const key of Object.keys(SW_SVG_DEFS) as SwSpriteKey[]) {
		sprites[key] = frames.get(key) ?? whitePixel;
	}

	let destroyed = false;
	return {
		sprites,
		glowRadial,
		glowLinear,
		whitePixel,
		sparkDot,
		source: base.source,
		destroy: () => {
			if (destroyed) return;
			destroyed = true;
			for (let i = ownedTextures.length - 1; i >= 0; i -= 1) {
				const tex = ownedTextures[i];
				tex.destroy(tex === base);
			}
		}
	};
}
