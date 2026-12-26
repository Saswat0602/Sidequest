import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import type { SpriteKey } from '#lib/games/nebula-dash/game/types.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import {
	createSpriteDataUri,
	isPlayerSpriteKey,
	NEBULA_SVG_DEFS
} from '#lib/games/nebula-dash/renderer/svg-defs.js';

export interface NebulaTextureBank {
	readonly sprites: Record<SpriteKey, Texture>;
	readonly glowHalo: Texture;
	readonly nebulaWash: Texture;
	readonly bulletBolt: Texture;
	readonly bulletOrb: Texture;
	readonly scrapDiamond: Texture;
	readonly sparkDot: Texture;
	readonly whitePixel: Texture;
	readonly hasSprite: (key: SpriteKey) => boolean;
	readonly applySkin: (skinId: ShipSkinId, signal: AbortSignal) => Promise<readonly Texture[]>;
	readonly releaseTextures: (textures: readonly Texture[]) => void;
	readonly destroy: () => void;
}

const ALIAS_TARGETS: Readonly<Partial<Record<SpriteKey, SpriteKey>>> = {
	player_valkyrie: 'player_mk1_viper',
	player_titan: 'player_mk5_aegis',
	player_spectre: 'player_mk4_phantom',
	enemy_swarmer: 'enemy_dart'
};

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

interface PackedAtlas {
	readonly base: Texture;
	readonly source: TextureSource;
	readonly frames: Map<string, Texture>;
}

const ATLAS_PAD = 4;
const ATLAS_MAX_W = 2048;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(w));
	canvas.height = Math.max(1, Math.round(h));
	return canvas;
}

function drawGlowHalo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	const cx = x + w * 0.5;
	const cy = y + h * 0.5;
	const r = w * 0.5;
	const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
	g.addColorStop(0, 'rgba(255,255,255,0.65)');
	g.addColorStop(0.4, 'rgba(255,255,255,0.22)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = g;
	ctx.fillRect(x, y, w, h);
}

function drawNebulaWash(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	const cx = x + w * 0.5;
	const cy = y + h * 0.5;
	const g = ctx.createRadialGradient(cx, cy, w * 0.04, cx, cy, w * 0.5);
	g.addColorStop(0, 'rgba(255,255,255,0.42)');
	g.addColorStop(0.48, 'rgba(255,255,255,0.16)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = g;
	ctx.fillRect(x, y, w, h);
}

function drawBulletBolt(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	ctx.fillStyle = '#ffffff';
	ctx.beginPath();
	ctx.roundRect(x + w * 0.18, y + h * 0.05, w * 0.64, h * 0.9, w * 0.32);
	ctx.fill();
}

function drawBulletOrb(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	const cx = x + w * 0.5;
	const cy = y + h * 0.5;
	const r = w * 0.47;
	const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
	g.addColorStop(0, 'rgba(255,255,255,1)');
	g.addColorStop(0.45, 'rgba(255,255,255,0.92)');
	g.addColorStop(0.85, 'rgba(255,255,255,0.3)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = g;
	ctx.beginPath();
	ctx.arc(cx, cy, r, 0, Math.PI * 2);
	ctx.fill();
}

function drawScrapDiamond(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number
) {
	ctx.fillStyle = '#ffffff';
	ctx.beginPath();
	ctx.moveTo(x + w * 0.5, y + 2);
	ctx.lineTo(x + w - 2, y + h * 0.5);
	ctx.lineTo(x + w * 0.5, y + h - 2);
	ctx.lineTo(x + 2, y + h * 0.5);
	ctx.closePath();
	ctx.fill();
}

function drawSparkDot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	ctx.fillStyle = '#ffffff';
	ctx.beginPath();
	ctx.arc(x + w * 0.5, y + h * 0.5, w * 0.44, 0, Math.PI * 2);
	ctx.fill();
}

function drawWhitePixel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(x, y, w, h);
}

function shelfPack(
	entries: readonly PackEntry[],
	maxW: number
): {
	width: number;
	height: number;
	placed: PlacedEntry[];
} {
	const sorted = [...entries].sort((a, b) => b.h - a.h);
	const placed: PlacedEntry[] = [];
	let cursorX = ATLAS_PAD;
	let cursorY = ATLAS_PAD;
	let shelfH = 0;
	let usedW = 0;

	for (const entry of sorted) {
		if (cursorX + entry.w + ATLAS_PAD > maxW && cursorX > ATLAS_PAD) {
			cursorX = ATLAS_PAD;
			cursorY += shelfH + ATLAS_PAD;
			shelfH = 0;
		}
		placed.push({ ...entry, x: cursorX, y: cursorY });
		cursorX += entry.w + ATLAS_PAD;
		if (cursorX > usedW) usedW = cursorX;
		if (entry.h > shelfH) shelfH = entry.h;
	}
	const totalH = cursorY + shelfH + ATLAS_PAD;
	const width = Math.max(64, Math.min(maxW, Math.ceil(usedW / 32) * 32));
	const height = Math.max(64, Math.ceil(totalH / 32) * 32);
	return { width, height, placed };
}

function buildAtlas(entries: readonly PackEntry[], maxW = ATLAS_MAX_W): PackedAtlas {
	const { width, height, placed } = shelfPack(entries, maxW);
	const canvas = makeCanvas(width, height);
	const ctx = canvas.getContext('2d');
	if (ctx) {
		for (const item of placed) {
			item.draw(ctx, item.x, item.y, item.w, item.h);
		}
	}
	const base = Texture.from(canvas);
	const source = base.source;
	trackTexture(source);
	const frames = new Map<string, Texture>();
	for (const item of placed) {
		frames.set(
			item.id,
			new Texture({
				source,
				frame: new Rectangle(item.x, item.y, item.w, item.h)
			})
		);
	}
	return { base, source, frames };
}

function requireFrame(atlas: PackedAtlas, id: string): Texture {
	const frame = atlas.frames.get(id);
	if (!frame) throw new Error(`Missing packed sprite frame: ${id}`);
	return frame;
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

function spriteScale(defW: number, defH: number): number {
	return Math.max(defW, defH) >= 180 ? 1.0 : 1.5;
}

async function loadSvgEntries(
	keys: readonly SpriteKey[],
	skinId: ShipSkinId,
	signal: AbortSignal
): Promise<PackEntry[]> {
	const images = await Promise.all(keys.map((k) => loadSvg(k, skinId, signal)));
	signal.throwIfAborted();
	return keys.map((key, idx) => {
		const def = NEBULA_SVG_DEFS[key];
		const scale = spriteScale(def.w, def.h);
		const img = images[idx];
		return {
			id: key,
			w: Math.max(1, Math.round(def.w * scale)),
			h: Math.max(1, Math.round(def.h * scale)),
			draw: (ctx, x, y, w, h) => {
				if (img) ctx.drawImage(img, x, y, w, h);
			}
		};
	});
}

function proceduralEntries(): PackEntry[] {
	return [
		{ id: '__glowHalo', w: 64, h: 64, draw: drawGlowHalo },
		{ id: '__nebulaWash', w: 256, h: 256, draw: drawNebulaWash },
		{ id: '__bulletBolt', w: 16, h: 40, draw: drawBulletBolt },
		{ id: '__bulletOrb', w: 32, h: 32, draw: drawBulletOrb },
		{ id: '__scrapDiamond', w: 24, h: 24, draw: drawScrapDiamond },
		{ id: '__sparkDot', w: 16, h: 16, draw: drawSparkDot },
		{ id: '__whitePixel', w: 8, h: 8, draw: drawWhitePixel }
	];
}

function destroyAtlas(atlas: PackedAtlas | null): void {
	if (!atlas) return;
	for (const tex of atlas.frames.values()) tex.destroy(false);
	atlas.frames.clear();
	atlas.base.destroy(true);
}

export async function createNebulaTextureBank(
	signal: AbortSignal,
	initialSkin: ShipSkinId = 'factory'
): Promise<NebulaTextureBank> {
	const loading = new AbortController();
	const loadSignal = AbortSignal.any([signal, loading.signal]);
	const allKeys = Object.keys(NEBULA_SVG_DEFS) as SpriteKey[];
	const uniqueKeys = allKeys.filter((key) => ALIAS_TARGETS[key] === undefined);
	const playerKeys = uniqueKeys.filter((key) => isPlayerSpriteKey(key));
	const staticKeys = uniqueKeys.filter((key) => !isPlayerSpriteKey(key));

	let destroyed = false;
	let currentSkin: ShipSkinId = initialSkin;
	let skinEpoch = 0;
	let staticAtlas: PackedAtlas | null = null;
	let playerAtlas: PackedAtlas | null = null;
	const pendingBases = new Map<TextureSource, Texture>();
	const spriteMap = {} as Record<SpriteKey, Texture>;

	const syncAliases = (): void => {
		for (const [alias, target] of Object.entries(ALIAS_TARGETS) as [SpriteKey, SpriteKey][]) {
			spriteMap[alias] = spriteMap[target];
		}
	};

	const destroy = (): void => {
		if (destroyed) return;
		destroyed = true;
		loading.abort();
		destroyAtlas(staticAtlas);
		destroyAtlas(playerAtlas);
		staticAtlas = null;
		playerAtlas = null;
		for (const base of pendingBases.values()) base.destroy(true);
		pendingBases.clear();
	};

	const releaseTextures = (textures: readonly Texture[]): void => {
		const sourcesToDestroy = new Set<TextureSource>();
		for (const tex of textures) {
			const src = tex.source;
			if (pendingBases.has(src)) sourcesToDestroy.add(src);
			tex.destroy(false);
		}
		for (const src of sourcesToDestroy) {
			const base = pendingBases.get(src);
			pendingBases.delete(src);
			base?.destroy(true);
		}
	};

	try {
		const [playerEntries, staticEntries] = await Promise.all([
			loadSvgEntries(playerKeys, currentSkin, loadSignal),
			loadSvgEntries(staticKeys, currentSkin, loadSignal)
		]);
		loadSignal.throwIfAborted();

		playerAtlas = buildAtlas(playerEntries, 1024);
		staticAtlas = buildAtlas([...staticEntries, ...proceduralEntries()], ATLAS_MAX_W);

		const sparkDot = requireFrame(staticAtlas, '__sparkDot');
		const glowHalo = requireFrame(staticAtlas, '__glowHalo');
		const nebulaWash = requireFrame(staticAtlas, '__nebulaWash');
		const bulletBolt = requireFrame(staticAtlas, '__bulletBolt');
		const bulletOrb = requireFrame(staticAtlas, '__bulletOrb');
		const scrapDiamond = requireFrame(staticAtlas, '__scrapDiamond');
		const whitePixel = requireFrame(staticAtlas, '__whitePixel');

		for (const key of playerKeys) spriteMap[key] = playerAtlas.frames.get(key) ?? sparkDot;
		for (const key of staticKeys) spriteMap[key] = staticAtlas.frames.get(key) ?? sparkDot;
		syncAliases();

		return {
			sprites: spriteMap,
			glowHalo,
			nebulaWash,
			bulletBolt,
			bulletOrb,
			scrapDiamond,
			sparkDot,
			whitePixel,
			hasSprite: (key) => {
				const resolved = ALIAS_TARGETS[key] ?? key;
				return Boolean(playerAtlas?.frames.has(resolved) || staticAtlas?.frames.has(resolved));
			},
			async applySkin(skinId, skinSignal) {
				if (destroyed || skinId === currentSkin) return [];
				const merged = AbortSignal.any([skinSignal, loading.signal]);
				currentSkin = skinId;
				const myEpoch = ++skinEpoch;
				const entries = await loadSvgEntries(playerKeys, skinId, merged);
				merged.throwIfAborted();
				if (destroyed || myEpoch !== skinEpoch) return [];
				const nextAtlas = buildAtlas(entries, 1024);
				const prevAtlas = playerAtlas;
				playerAtlas = nextAtlas;
				const replaced: Texture[] = [];
				if (prevAtlas) {
					pendingBases.set(prevAtlas.source, prevAtlas.base);
					for (const tex of prevAtlas.frames.values()) replaced.push(tex);
					prevAtlas.frames.clear();
				}
				for (const key of playerKeys) {
					spriteMap[key] = nextAtlas.frames.get(key) ?? sparkDot;
				}
				syncAliases();
				return replaced;
			},
			releaseTextures,
			destroy
		};
	} catch (error: unknown) {
		destroy();
		throw error;
	}
}
