import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Texture } from 'pixi.js';
import type { SpriteKey } from '#lib/games/nebula-dash/game/types.js';
import { createSpriteDataUri, NEBULA_SVG_DEFS } from '#lib/games/nebula-dash/renderer/svg-defs.js';

export interface NebulaTextureBank {
	readonly sprites: Readonly<Record<SpriteKey, Texture>>;
	readonly glowHalo: Texture;
	readonly bulletBolt: Texture;
	readonly bulletOrb: Texture;
	readonly scrapDiamond: Texture;
	readonly sparkDot: Texture;
	readonly destroy: () => void;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	return canvas;
}

function bakeGlowHalo(): Texture {
	const c = makeCanvas(64, 64);
	const ctx = c.getContext('2d');
	if (ctx) {
		const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
		g.addColorStop(0, 'rgba(255,255,255,0.65)');
		g.addColorStop(0.4, 'rgba(255,255,255,0.22)');
		g.addColorStop(1, 'rgba(255,255,255,0)');
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, 64, 64);
	}
	return Texture.from(c);
}

function bakeBulletBolt(): Texture {
	const c = makeCanvas(16, 40);
	const ctx = c.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.roundRect(3, 2, 10, 36, 5);
		ctx.fill();
	}
	return Texture.from(c);
}

function bakeBulletOrb(): Texture {
	const c = makeCanvas(32, 32);
	const ctx = c.getContext('2d');
	if (ctx) {
		const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
		g.addColorStop(0, 'rgba(255,255,255,1)');
		g.addColorStop(0.45, 'rgba(255,255,255,0.92)');
		g.addColorStop(0.85, 'rgba(255,255,255,0.3)');
		g.addColorStop(1, 'rgba(255,255,255,0)');
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(16, 16, 15, 0, Math.PI * 2);
		ctx.fill();
	}
	return Texture.from(c);
}

function bakeScrapDiamond(): Texture {
	const c = makeCanvas(24, 24);
	const ctx = c.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.moveTo(12, 2);
		ctx.lineTo(22, 12);
		ctx.lineTo(12, 22);
		ctx.lineTo(2, 12);
		ctx.closePath();
		ctx.fill();
	}
	return Texture.from(c);
}

function bakeSparkDot(): Texture {
	const c = makeCanvas(16, 16);
	const ctx = c.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(8, 8, 7, 0, Math.PI * 2);
		ctx.fill();
	}
	return Texture.from(c);
}

function loadSvg(key: SpriteKey, signal: AbortSignal): Promise<HTMLImageElement | null> {
	signal.throwIfAborted();
	const img = new Image();
	return new Promise((resolve, reject) => {
		const detach = (): void => {
			img.removeEventListener('load', onLoad);
			img.removeEventListener('error', onError);
			signal.removeEventListener('abort', onAbort);
		};
		const onLoad = (): void => {
			detach();
			resolve(img);
		};
		const onError = (): void => {
			detach();
			resolve(null);
		};
		const onAbort = (): void => {
			detach();
			img.removeAttribute('src');
			reject(new DOMException('Sprite loading was cancelled', 'AbortError'));
		};
		img.addEventListener('load', onLoad);
		img.addEventListener('error', onError);
		signal.addEventListener('abort', onAbort);
		img.src = createSpriteDataUri(key);
	});
}

function rasterizeSvgTexture(key: SpriteKey, img: HTMLImageElement | null): Texture {
	const def = NEBULA_SVG_DEFS[key];
	const scale = 1.5;
	const c = makeCanvas(Math.round(def.w * scale), Math.round(def.h * scale));
	const ctx = c.getContext('2d');
	if (ctx && img) {
		ctx.drawImage(img, 0, 0, c.width, c.height);
	}
	return Texture.from(c);
}

export async function createNebulaTextureBank(signal: AbortSignal): Promise<NebulaTextureBank> {
	const loading = new AbortController();
	const loadSignal = AbortSignal.any([signal, loading.signal]);
	const spriteMap: Partial<Record<SpriteKey, Texture>> = {};
	const allTextures: Texture[] = [];
	const own = (texture: Texture): Texture => {
		allTextures.push(texture);
		trackTexture(texture.source);
		return texture;
	};
	const destroy = (): void => {
		for (const texture of allTextures) texture.destroy(true);
		allTextures.length = 0;
	};

	try {
		const keys = Object.keys(NEBULA_SVG_DEFS) as SpriteKey[];
		await Promise.all(
			keys.map(async (key) => {
				const image = await loadSvg(key, loadSignal);
				loadSignal.throwIfAborted();
				spriteMap[key] = own(rasterizeSvgTexture(key, image));
			})
		);
		loadSignal.throwIfAborted();
		return {
			sprites: spriteMap as Record<SpriteKey, Texture>,
			glowHalo: own(bakeGlowHalo()),
			bulletBolt: own(bakeBulletBolt()),
			bulletOrb: own(bakeBulletOrb()),
			scrapDiamond: own(bakeScrapDiamond()),
			sparkDot: own(bakeSparkDot()),
			destroy
		};
	} catch (error: unknown) {
		loading.abort();
		destroy();
		throw error;
	}
}
