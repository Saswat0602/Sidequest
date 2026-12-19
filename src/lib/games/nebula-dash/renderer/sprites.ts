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

async function rasterizeSvgTexture(key: SpriteKey): Promise<Texture> {
	const def = NEBULA_SVG_DEFS[key];
	const scale = 1.5;
	const c = makeCanvas(Math.round(def.w * scale), Math.round(def.h * scale));
	const img = new Image();
	const loaded = await new Promise<boolean>((resolve) => {
		img.addEventListener('load', () => resolve(true), { once: true });
		img.addEventListener('error', () => resolve(false), { once: true });
		img.src = createSpriteDataUri(key);
	});
	const ctx = c.getContext('2d');
	if (ctx && loaded) {
		ctx.drawImage(img, 0, 0, c.width, c.height);
	}
	return Texture.from(c);
}

export async function createNebulaTextureBank(): Promise<NebulaTextureBank> {
	const keys = Object.keys(NEBULA_SVG_DEFS) as SpriteKey[];
	const bakedEntries = await Promise.all(
		keys.map(async (key) => [key, await rasterizeSvgTexture(key)] as const)
	);
	const spriteMap: Partial<Record<SpriteKey, Texture>> = {};
	const allTextures: Texture[] = [];
	for (const [key, tex] of bakedEntries) {
		spriteMap[key] = tex;
		allTextures.push(tex);
	}
	const glowHalo = bakeGlowHalo();
	const bulletBolt = bakeBulletBolt();
	const bulletOrb = bakeBulletOrb();
	const scrapDiamond = bakeScrapDiamond();
	const sparkDot = bakeSparkDot();
	allTextures.push(glowHalo, bulletBolt, bulletOrb, scrapDiamond, sparkDot);

	let disposed = false;
	return {
		sprites: spriteMap as Record<SpriteKey, Texture>,
		glowHalo,
		bulletBolt,
		bulletOrb,
		scrapDiamond,
		sparkDot,
		destroy: () => {
			if (disposed) return;
			disposed = true;
			for (let i = 0; i < allTextures.length; i += 1) {
				allTextures[i].destroy(true);
			}
		}
	};
}
