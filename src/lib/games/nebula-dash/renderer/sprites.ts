import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Texture } from 'pixi.js';
import type { SpriteKey } from '#lib/games/nebula-dash/game/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import {
	COMBAT_EXTRA_SPRITES,
	CORE_MENU_SPRITES,
	createSpriteDataUri,
	isPlayerSpriteKey,
	NEBULA_SVG_DEFS
} from '#lib/games/nebula-dash/renderer/svg-defs.js';

export interface NebulaTextureBank {
	readonly sprites: Record<SpriteKey, Texture>;
	readonly glowHalo: Texture;
	readonly bulletBolt: Texture;
	readonly bulletOrb: Texture;
	readonly scrapDiamond: Texture;
	readonly sparkDot: Texture;
	readonly hasSprite: (key: SpriteKey) => boolean;
	readonly bakeCombatExtras: (signal: AbortSignal) => Promise<void>;
	readonly applySkin: (skinId: ShipSkinId, signal: AbortSignal) => Promise<readonly Texture[]>;
	readonly releaseTextures: (textures: readonly Texture[]) => void;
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

function loadSvg(
	key: SpriteKey,
	skinId: ShipSkinId,
	signal: AbortSignal
): Promise<HTMLImageElement | null> {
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
		img.src = createSpriteDataUri(key, skinId);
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

export async function createNebulaTextureBank(
	signal: AbortSignal,
	initialSkin: ShipSkinId = 'factory'
): Promise<NebulaTextureBank> {
	const loading = new AbortController();
	const loadSignal = AbortSignal.any([signal, loading.signal]);
	const owned = new Set<Texture>();
	const bakedKeys = new Set<SpriteKey>();
	let destroyed = false;
	let currentSkin: ShipSkinId = initialSkin;
	let skinEpoch = 0;

	const own = (texture: Texture): Texture => {
		owned.add(texture);
		trackTexture(texture.source);
		return texture;
	};
	const releaseTextures = (textures: readonly Texture[]): void => {
		for (const texture of textures) {
			if (owned.delete(texture)) {
				texture.destroy(true);
			}
		}
	};
	const destroy = (): void => {
		if (destroyed) return;
		destroyed = true;
		loading.abort();
		for (const texture of owned) texture.destroy(true);
		owned.clear();
		bakedKeys.clear();
	};

	const sparkDot = own(bakeSparkDot());
	const spriteMap = {} as Record<SpriteKey, Texture>;
	for (const key of Object.keys(NEBULA_SVG_DEFS) as SpriteKey[]) {
		spriteMap[key] = sparkDot;
	}

	async function bakeKeyList(keys: readonly SpriteKey[], skinId: ShipSkinId, sig: AbortSignal) {
		const merged = AbortSignal.any([sig, loading.signal]);
		const batchEpoch = skinEpoch;
		const batchSkin = currentSkin;
		const targetSkin = skinId ?? batchSkin;
		const replaced: Texture[] = [];
		await Promise.all(
			keys.map(async (key) => {
				const image = await loadSvg(key, targetSkin, merged);
				merged.throwIfAborted();
				if (destroyed) return;
				if (isPlayerSpriteKey(key) && batchEpoch !== skinEpoch) return;
				const prev = spriteMap[key];
				spriteMap[key] = own(rasterizeSvgTexture(key, image));
				bakedKeys.add(key);
				if (prev !== sparkDot) replaced.push(prev);
			})
		);
		return replaced;
	}

	try {
		await bakeKeyList(CORE_MENU_SPRITES, currentSkin, loadSignal);
		loadSignal.throwIfAborted();
		const glowHalo = own(bakeGlowHalo());
		const bulletBolt = own(bakeBulletBolt());
		const bulletOrb = own(bakeBulletOrb());
		const scrapDiamond = own(bakeScrapDiamond());

		return {
			sprites: spriteMap,
			glowHalo,
			bulletBolt,
			bulletOrb,
			scrapDiamond,
			sparkDot,
			hasSprite: (key) => bakedKeys.has(key),
			async bakeCombatExtras(extraSignal) {
				if (destroyed) return;
				const pending = COMBAT_EXTRA_SPRITES.filter((k) => !bakedKeys.has(k));
				if (pending.length === 0) return;
				let lastEpoch = skinEpoch;
				// Batch in two small waves so mobile UI stays responsive during run start.
				const mid = Math.ceil(pending.length / 2);
				const replacedA = await bakeKeyList(pending.slice(0, mid), currentSkin, extraSignal);
				releaseTextures(replacedA);
				if (destroyed) return;
				const replacedB = await bakeKeyList(pending.slice(mid), currentSkin, extraSignal);
				releaseTextures(replacedB);
				while (!destroyed && skinEpoch !== lastEpoch) {
					lastEpoch = skinEpoch;
					const playerExtras = COMBAT_EXTRA_SPRITES.filter((k) => isPlayerSpriteKey(k));
					const stale = await bakeKeyList(playerExtras, currentSkin, extraSignal);
					releaseTextures(stale);
				}
			},
			async applySkin(skinId, skinSignal) {
				if (destroyed || skinId === currentSkin) return [];
				currentSkin = skinId;
				skinEpoch += 1;
				const activePlayerKeys = [...bakedKeys].filter((k) => isPlayerSpriteKey(k));
				return bakeKeyList(activePlayerKeys, skinId, skinSignal);
			},
			releaseTextures,
			destroy
		};
	} catch (error: unknown) {
		destroy();
		throw error;
	}
}
