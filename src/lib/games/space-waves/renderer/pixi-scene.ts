import { PixiHost } from '#lib/platform/engine/pixi-host.js';
import { trackTexture } from '#lib/platform/engine/runtime-resources.js';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
	MAX_LOOKAHEAD_BLOCKS,
	PLAYER_SCREEN_X_RATIO,
	VIEWPORT_HEIGHT_BLOCKS,
	WORLD_CEILING_Y,
	WORLD_FLOOR_Y
} from '#lib/games/space-waves/game/constants.js';
import { evalObstaclePos } from '#lib/games/space-waves/game/obstacle-eval.js';
import { getSlope45WorldVertices } from '#lib/games/space-waves/game/swept-collision.js';
import type {
	LevelDef,
	ObstacleDef,
	PracticeCheckpoint,
	ThemePalette
} from '#lib/games/space-waves/game/types.js';
import { createHexPatternTexture } from '#lib/games/space-waves/renderer/hex-pattern.js';
import { ParticlePool } from '#lib/games/space-waves/renderer/particle-pool.js';
import {
	bakeSpaceWavesAtlas,
	type SwTextureBank
} from '#lib/games/space-waves/renderer/sprites.js';
import type { SwArrowSpriteKey } from '#lib/games/space-waves/renderer/svg-defs.js';
import { hexToCss } from '#lib/games/space-waves/renderer/theme-palettes.js';
import { TrailRibbonMesh } from '#lib/games/space-waves/renderer/trail-ribbon.js';
import { TrailTextureCache } from '#lib/games/space-waves/renderer/trail-styles.js';
import type { SwTrailStyleId } from '#lib/games/space-waves/progression/types.js';

interface DynamicNode {
	readonly def: ObstacleDef;
	readonly sprite: Sprite;
	readonly glow: Sprite | null;
	readonly spinSpeed: number;
}

interface StarDot {
	readonly sprite: Sprite;
	readonly nx: number;
	readonly ny: number;
	readonly depth: number;
}

const MAX_GHOSTS = 5;
const STAR_COUNT = 56;

export interface SwSceneCallbacks {
	readonly onContextLost?: () => void;
	readonly onContextRestored?: () => void;
}

function createGradientTexture(topHex: number, bottomHex: number): Texture {
	const canvas = document.createElement('canvas');
	canvas.width = 4;
	canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const grad = ctx.createLinearGradient(0, 0, 0, 128);
		grad.addColorStop(0, hexToCss(topHex));
		grad.addColorStop(1, hexToCss(bottomHex));
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, 4, 128);
	}
	const tex = Texture.from(canvas);
	trackTexture(tex.source);
	return tex;
}

/**
 * Three-RenderGroup PixiJS v8 scene for Space Waves:
 * - bgGroup: static gradient backdrop + parallax stars/grid
 * - worldGroup: blocks, slopes, hazards, trail ribbon, arrow, ghosts, checkpoint flags
 * - fxGroup: additive glow halo + pre-warmed ParticleContainer pool
 */
export class SpaceWavesPixiScene {
	public readonly host: PixiHost;
	public readonly canvas: HTMLCanvasElement;
	private readonly containerEl: HTMLElement;
	private readonly callbacks: SwSceneCallbacks;

	private bank: SwTextureBank | null = null;
	private bgTexture: Texture | null = null;
	private hexTexture: Texture | null = null;
	private bgSprite: Sprite | null = null;
	private readonly parallaxGrid = new Graphics();
	private readonly speedLineContainer = new Container();
	private readonly speedLineSprites: Array<{
		sprite: Sprite;
		ny: number;
		len: number;
		speed: number;
		phase: number;
	}> = [];
	private readonly ceilGlow: Sprite[] = [];
	private readonly bgGroup = new Container({ isRenderGroup: true });
	private readonly worldGroup = new Container({ isRenderGroup: true });
	private readonly fxGroup = new Container({ isRenderGroup: true });

	private readonly levelStatic = new Graphics();
	private readonly boundaryGraphics = new Graphics();
	private readonly dynamicContainer = new Container();
	private readonly glowContainer = new Container();
	private readonly flagContainer = new Container();
	private readonly ghostContainer = new Container();

	private trail: TrailRibbonMesh | null = null;
	private trailTextures: TrailTextureCache | null = null;
	private particles: ParticlePool | null = null;
	private shardPool: ParticlePool | null = null;
	private shockwaveSprite: Sprite | null = null;
	private shockwaveTime = 0;
	private shockwaveDuration = 0.36;
	private shockwaveReduced = false;
	private playerSprite: Sprite | null = null;
	private playerGlow: Sprite | null = null;

	private readonly dynamicNodes: DynamicNode[] = [];
	private readonly diamondSprites = new Map<string, Sprite>();
	private readonly stars: StarDot[] = [];
	private readonly ghostSprites: Sprite[] = [];
	private readonly ghostWasAlive = new Uint8Array(MAX_GHOSTS);
	private readonly ghostLastX = new Float64Array(MAX_GHOSTS);
	private readonly ghostLastY = new Float64Array(MAX_GHOSTS);
	private readonly flagSprites: Sprite[] = [];

	private resizeObserver: ResizeObserver | null = null;
	private width = 960;
	private height = 540;
	private pixelsPerBlock = 45;
	private lookaheadWidthBlocks = 21.3;
	private cameraLeftX = 0;

	private activeTheme: ThemePalette | null = null;
	private activeLevel: LevelDef | null = null;
	private activeArrowKey: SwArrowSpriteKey = 'arrow_classic';
	private activeArrowColor = 0xffffff;
	private activeTrailColor = 0x68c3c9;
	private activeTrailAlpha = 0.92;
	private activeTrailStyle: SwTrailStyleId = 'solid';
	private activeGradientStops: readonly string[] | undefined = undefined;
	private endlessMode = false;
	private lastBoundaryEndX = -1;
	private shakeTime = 0;
	private shakeAmp = 0;
	private evalScratch = { x: 0, y: 0 };
	private destroyed = false;

	private readonly handleContextLost = (e: Event): void => {
		e.preventDefault();
		this.callbacks.onContextLost?.();
	};
	private readonly handleContextRestored = (): void => {
		this.callbacks.onContextRestored?.();
	};

	constructor(containerEl: HTMLElement, callbacks: SwSceneCallbacks = {}) {
		this.containerEl = containerEl;
		this.callbacks = callbacks;
		this.canvas = document.createElement('canvas');
		this.canvas.className = 'block h-full w-full';
		this.canvas.style.touchAction = 'none';
		this.canvas.style.userSelect = 'none';
		this.canvas.style.webkitUserSelect = 'none';
		this.containerEl.appendChild(this.canvas);

		this.host = new PixiHost(() => this.disposeSceneResources());

		for (const g of [this.bgGroup, this.worldGroup, this.fxGroup]) {
			g.eventMode = 'none';
			g.interactiveChildren = false;
		}
		this.dynamicContainer.eventMode = 'none';
		this.dynamicContainer.interactiveChildren = false;
		this.glowContainer.eventMode = 'none';
		this.glowContainer.interactiveChildren = false;
		this.flagContainer.eventMode = 'none';
		this.ghostContainer.eventMode = 'none';
	}

	public async init(): Promise<boolean> {
		const isMobile =
			typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
		const resolution = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
		const rect = this.containerEl.getBoundingClientRect();
		this.width = Math.max(320, Math.round(rect.width || 960));
		this.height = Math.max(240, Math.round(rect.height || 540));

		const ok = await this.host.init({
			canvas: this.canvas,
			width: this.width,
			height: this.height,
			resolution,
			autoDensity: true,
			antialias: false,
			backgroundAlpha: 1,
			backgroundColor: 0x070b1a,
			preference: 'webgl'
		});
		if (!ok || this.destroyed) return false;

		this.bank = await bakeSpaceWavesAtlas(this.host.signal);
		if (!this.bank || this.destroyed || this.host.signal.aborted) return false;

		this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
		this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

		const stage = this.host.app.stage;
		stage.eventMode = 'none';
		stage.interactiveChildren = false;
		stage.addChild(this.bgGroup, this.worldGroup, this.fxGroup);

		this.buildStarfield();
		this.parallaxGrid.eventMode = 'none';
		this.speedLineContainer.eventMode = 'none';
		this.speedLineContainer.interactiveChildren = false;
		this.bgGroup.addChild(this.parallaxGrid, this.speedLineContainer);
		this.buildSpeedLines();
		this.trail = new TrailRibbonMesh(this.activeTrailColor, 0.14);
		this.trailTextures = new TrailTextureCache();
		this.applyTrailStyle();
		this.particles = new ParticlePool(this.bank.sparkDot, true);
		this.shardPool = new ParticlePool(this.bank.sprites.fx_shard, false);
		this.shockwaveSprite = new Sprite({
			texture: this.bank.sprites.fx_shockwave_ring,
			anchor: 0.5
		});
		this.shockwaveSprite.blendMode = 'add';
		this.shockwaveSprite.visible = false;
		for (let i = 0; i < 2; i += 1) {
			const edgeGlow = new Sprite({ texture: this.bank.glowLinear, anchor: { x: 0, y: 0.5 } });
			edgeGlow.blendMode = 'add';
			edgeGlow.alpha = 0.28;
			this.ceilGlow.push(edgeGlow);
			this.fxGroup.addChild(edgeGlow);
		}
		this.playerGlow = new Sprite({ texture: this.bank.glowRadial, anchor: 0.5 });
		this.playerGlow.blendMode = 'add';
		this.playerGlow.alpha = 0.55;
		this.playerGlow.tint = this.activeTrailColor;

		this.playerSprite = new Sprite({
			texture: this.bank.sprites[this.activeArrowKey],
			anchor: 0.5
		});
		this.playerSprite.tint = this.activeArrowColor;

		for (let i = 0; i < MAX_GHOSTS; i += 1) {
			const ghost = new Sprite({ texture: this.bank.sprites.arrow_ghost, anchor: 0.5 });
			ghost.visible = false;
			ghost.alpha = 0.6;
			this.ghostSprites.push(ghost);
			this.ghostContainer.addChild(ghost);
		}

		this.worldGroup.addChild(
			this.boundaryGraphics,
			this.levelStatic,
			this.glowContainer,
			this.dynamicContainer,
			this.flagContainer,
			this.ghostContainer,
			this.trail.mesh,
			this.playerGlow,
			this.playerSprite
		);
		this.fxGroup.addChild(this.particles.container, this.shardPool.container, this.shockwaveSprite);

		this.updateViewportMetrics(this.width, this.height);
		this.resizeObserver = new ResizeObserver((entries) => {
			const box = entries[0]?.contentRect;
			if (!box || this.destroyed) return;
			const nextW = Math.max(240, Math.round(box.width));
			const nextH = Math.max(180, Math.round(box.height));
			if (nextW === this.width && nextH === this.height) return;
			this.width = nextW;
			this.height = nextH;
			this.host.app.renderer.resize(nextW, nextH);
			this.updateViewportMetrics(nextW, nextH);
			if (this.activeLevel && this.activeTheme) {
				this.rebuildLevelGeometry(this.activeLevel, this.activeTheme);
			}
		});
		this.resizeObserver.observe(this.containerEl);

		// Hidden warmup render avoids lazy GPU texture upload stutter on frame 1.
		this.host.app.renderer.render(this.host.app.stage);
		return true;
	}

	private buildStarfield(): void {
		if (!this.bank) return;
		for (let i = 0; i < STAR_COUNT; i += 1) {
			const s = new Sprite({ texture: this.bank.sparkDot, anchor: 0.5 });
			const depth = 0.15 + ((i * 37) % 100) / 140;
			const nx = ((i * 73) % 1000) / 1000;
			const ny = ((i * 197 + 11) % 1000) / 1000;
			s.alpha = 0.2 + depth * 0.5;
			s.scale.set(0.18 + depth * 0.26);
			this.stars.push({ sprite: s, nx, ny, depth });
			this.bgGroup.addChild(s);
		}
	}

	private buildSpeedLines(): void {
		if (!this.bank) return;
		for (let i = 0; i < 14; i += 1) {
			const sprite = new Sprite({ texture: this.bank.glowLinear, anchor: { x: 0, y: 0.5 } });
			const len = 50 + (i % 4) * 42;
			sprite.width = len;
			sprite.height = 2.4;
			sprite.alpha = 0.34;
			sprite.blendMode = 'add';
			this.speedLineSprites.push({
				sprite,
				ny: ((i * 79 + 13) % 100) / 100,
				len,
				speed: 120 + (i % 5) * 45,
				phase: i * 190
			});
			this.speedLineContainer.addChild(sprite);
		}
		this.speedLineContainer.visible = false;
	}

	private updateViewportMetrics(w: number, h: number): void {
		this.pixelsPerBlock = h / VIEWPORT_HEIGHT_BLOCKS;
		this.lookaheadWidthBlocks = Math.min(
			w / this.pixelsPerBlock,
			MAX_LOOKAHEAD_BLOCKS / (1 - PLAYER_SCREEN_X_RATIO)
		);
		if (this.bgSprite) {
			this.bgSprite.width = w;
			this.bgSprite.height = h;
		}
		if (this.ceilGlow.length === 2) {
			const ceilPx = (VIEWPORT_HEIGHT_BLOCKS - WORLD_CEILING_Y) * this.pixelsPerBlock;
			const floorPx = (VIEWPORT_HEIGHT_BLOCKS - WORLD_FLOOR_Y) * this.pixelsPerBlock;
			this.ceilGlow[0].x = 0;
			this.ceilGlow[0].y = ceilPx;
			this.ceilGlow[0].width = w;
			this.ceilGlow[0].height = 24;
			this.ceilGlow[1].x = 0;
			this.ceilGlow[1].y = floorPx;
			this.ceilGlow[1].width = w;
			this.ceilGlow[1].height = 24;
		}
		if (this.playerSprite && this.playerGlow) {
			const arrowSize = this.pixelsPerBlock * 0.72;
			this.playerSprite.width = arrowSize;
			this.playerSprite.height = arrowSize;
			this.playerGlow.width = arrowSize * 1.9;
			this.playerGlow.height = arrowSize * 1.9;
		}
		for (const g of this.ghostSprites) {
			const size = this.pixelsPerBlock * 0.66;
			g.width = size;
			g.height = size;
		}
		for (const s of this.stars) {
			s.sprite.y = s.ny * h;
		}
		for (const sl of this.speedLineSprites) {
			sl.sprite.y = sl.ny * h;
		}
		if (this.activeTheme) {
			this.rebuildStaticParallax(this.activeTheme);
		}
	}

	private applyTrailStyle(): void {
		if (!this.trail || !this.trailTextures) return;
		const useUnTinted =
			this.activeTrailStyle === 'prism' ||
			(this.activeGradientStops !== undefined && this.activeGradientStops.length >= 2);
		const tex = this.trailTextures.getTexture(this.activeTrailStyle, this.activeGradientStops);
		this.trail.setStyleTexture(
			tex,
			this.activeTrailStyle,
			useUnTinted ? 0xffffff : this.activeTrailColor,
			this.activeTrailAlpha
		);
	}

	public setCosmetics(
		arrowKey: SwArrowSpriteKey,
		arrowTint: number,
		trailTint: number,
		trailAlpha = 0.92,
		trailStyle: SwTrailStyleId = 'solid',
		gradientStops?: readonly string[]
	): void {
		this.activeArrowKey = arrowKey;
		this.activeArrowColor = arrowTint;
		this.activeTrailColor = trailTint;
		this.activeTrailAlpha = trailAlpha;
		this.activeTrailStyle = trailStyle;
		this.activeGradientStops = gradientStops;
		if (this.bank && this.playerSprite) {
			this.playerSprite.texture = this.bank.sprites[arrowKey];
			this.playerSprite.tint = arrowTint;
		}
		if (this.playerGlow) this.playerGlow.tint = trailTint;
		this.applyTrailStyle();
	}

	public setLevel(level: LevelDef, theme: ThemePalette, endless = false): void {
		this.activeLevel = level;
		this.activeTheme = theme;
		this.endlessMode = endless;
		this.ghostWasAlive.fill(0);
		this.clearFx();
		this.lastBoundaryEndX = -1;
		this.applyThemeBackground(theme);
		this.rebuildLevelGeometry(level, theme);
		this.trail?.setAlpha(this.activeTrailAlpha);
		this.trail?.reset(0, level.spawnY);
		this.particles?.clear();
		this.setCheckpoints([]);
	}

	/** Rebuilds active chunk obstacles for Endless mode without touching trail/particles. */
	public syncEndlessObstacles(
		obstacles: readonly ObstacleDef[],
		theme: ThemePalette,
		minX: number,
		maxX: number,
		collectedIds: ReadonlySet<string>
	): void {
		const ppb = this.pixelsPerBlock;
		this.levelStatic.clear();
		this.clearDynamicNodes();
		this.drawBoundarySpan(minX - 24, maxX + 48, theme, true);
		for (const obs of obstacles) {
			if (obs.type === 'diamond' && collectedIds.has(obs.id)) continue;
			this.addObstacleVisual(obs, theme, ppb);
		}
	}

	private applyThemeBackground(theme: ThemePalette): void {
		if (this.bgTexture) {
			this.bgTexture.destroy(true);
			this.bgTexture = null;
		}
		if (this.hexTexture) {
			this.hexTexture.destroy(true);
			this.hexTexture = null;
		}
		this.bgTexture = createGradientTexture(theme.bgTop, theme.bgBottom);
		this.hexTexture = createHexPatternTexture(theme);
		if (!this.bgSprite) {
			this.bgSprite = new Sprite({ texture: this.bgTexture });
			this.bgGroup.addChildAt(this.bgSprite, 0);
		} else {
			this.bgSprite.texture = this.bgTexture;
		}
		this.bgSprite.width = this.width;
		this.bgSprite.height = this.height;
		for (const st of this.stars) {
			st.sprite.tint = theme.parallaxStyle === 'embers' ? 0xff7b33 : theme.accentColor;
		}
		for (const g of this.ceilGlow) {
			g.tint = theme.parallaxStyle === 'embers' ? theme.hazardGlow : theme.wallStroke;
			g.alpha = theme.parallaxStyle === 'embers' ? 0.42 : 0.24;
		}
		this.rebuildStaticParallax(theme);
	}

	private rebuildStaticParallax(theme: ThemePalette): void {
		const w = this.width;
		const h = this.height;
		this.parallaxGrid.clear();
		this.parallaxGrid.x = 0;
		const isGrid = theme.parallaxStyle === 'grid';
		this.parallaxGrid.visible = isGrid;
		if (isGrid) {
			const step = 64;
			for (let x = -step; x <= w + step * 2; x += step) {
				this.parallaxGrid.moveTo(x, 0).lineTo(x, h);
			}
			for (let y = 0; y <= h; y += step) {
				this.parallaxGrid.moveTo(-step, y).lineTo(w + step * 2, y);
			}
			this.parallaxGrid.stroke({ width: 1, color: theme.accentColor, alpha: 0.16 });
		}
		const isVoid = theme.parallaxStyle === 'void';
		this.speedLineContainer.visible = isVoid;
		for (const sl of this.speedLineSprites) {
			sl.sprite.tint = theme.accentColor;
			sl.sprite.y = sl.ny * h;
		}
	}

	/** Allows Dashboard/Settings to preview a theme palette immediately behind overlays. */
	public previewPalette(theme: ThemePalette): void {
		this.activeTheme = theme;
		this.applyThemeBackground(theme);
		if (this.activeLevel) {
			this.rebuildLevelGeometry(this.activeLevel, theme);
		}
	}

	private clearDynamicNodes(): void {
		for (const node of this.dynamicNodes) {
			node.sprite.destroy();
			node.glow?.destroy();
		}
		this.dynamicNodes.length = 0;
		this.diamondSprites.clear();
		this.dynamicContainer.removeChildren();
		this.glowContainer.removeChildren();
	}

	private drawBoundarySpan(
		startX: number,
		endX: number,
		theme: ThemePalette,
		allowSlide: boolean
	): void {
		const ppb = this.pixelsPerBlock;
		const spanW = (endX - startX) * ppb;
		const sx = startX * ppb;
		const floorY = (VIEWPORT_HEIGHT_BLOCKS - WORLD_FLOOR_Y) * ppb;
		const ceilY = (VIEWPORT_HEIGHT_BLOCKS - WORLD_CEILING_Y) * ppb;
		const edgeColor = allowSlide ? theme.wallStroke : theme.hazardGlow;
		const fillStyle = this.hexTexture
			? { texture: this.hexTexture, textureSpace: 'global' as const }
			: theme.wallFill;

		this.boundaryGraphics.clear();
		this.boundaryGraphics
			.rect(sx, 0, spanW, ceilY)
			.fill(fillStyle)
			.rect(sx, floorY, spanW, WORLD_FLOOR_Y * ppb + 8)
			.fill(fillStyle)
			// Dark inner bevel rim + razor-sharp bright outer double-rim stroke
			.moveTo(sx, ceilY - 3)
			.lineTo(sx + spanW, ceilY - 3)
			.stroke({ width: 6, color: 0x05070c, alpha: 0.72 })
			.moveTo(sx, ceilY)
			.lineTo(sx + spanW, ceilY)
			.stroke({ width: 2.2, color: edgeColor })
			.moveTo(sx, ceilY)
			.lineTo(sx + spanW, ceilY)
			.stroke({ width: 0.9, color: 0xffffff, alpha: 0.78 })
			.moveTo(sx, floorY + 3)
			.lineTo(sx + spanW, floorY + 3)
			.stroke({ width: 6, color: 0x05070c, alpha: 0.72 })
			.moveTo(sx, floorY)
			.lineTo(sx + spanW, floorY)
			.stroke({ width: 2.2, color: edgeColor })
			.moveTo(sx, floorY)
			.lineTo(sx + spanW, floorY)
			.stroke({ width: 0.9, color: 0xffffff, alpha: 0.78 });
		this.lastBoundaryEndX = endX;
	}

	private rebuildLevelGeometry(level: LevelDef, theme: ThemePalette): void {
		const ppb = this.pixelsPerBlock;
		this.levelStatic.clear();
		this.clearDynamicNodes();
		this.drawBoundarySpan(-24, level.lengthBlocks + 48, theme, level.allowSafeSlide);

		for (const obs of level.obstacles) {
			this.addObstacleVisual(obs, theme, ppb);
		}
	}

	private addObstacleVisual(obs: ObstacleDef, theme: ThemePalette, ppb: number): void {
		if (obs.type === 'block') {
			const w = (obs.w ?? 1) * ppb;
			const h = (obs.h ?? 1) * ppb;
			const x = obs.x * ppb;
			const y = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + (obs.h ?? 1))) * ppb;
			const edgeCol = obs.slideable === false ? theme.hazardGlow : theme.wallStroke;
			const fillStyle = this.hexTexture
				? { texture: this.hexTexture, textureSpace: 'global' as const }
				: theme.wallFill;
			this.levelStatic
				.rect(x, y, w, h)
				.fill(fillStyle)
				.stroke({ width: 5, color: 0x05070c, alpha: 0.65 })
				.rect(x, y, w, h)
				.stroke({ width: 2, color: edgeCol })
				.rect(x, y, w, h)
				.stroke({ width: 0.9, color: 0xffffff, alpha: 0.72 });
			return;
		}
		if (obs.type === 'slope45') {
			this.drawSlope(obs, theme, ppb);
			return;
		}
		if (!this.bank) return;

		if (obs.type === 'spike' || obs.type === 'miniSpike') {
			const w = obs.w ?? 1;
			const h = obs.h ?? (obs.type === 'miniSpike' ? 0.5 : 1);
			const key = obs.type === 'miniSpike' ? 'obs_mini_spike' : 'obs_spike';
			const sp = new Sprite({ texture: this.bank.sprites[key], anchor: 0.5 });
			sp.x = (obs.x + w * 0.5) * ppb;
			sp.y = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + h * 0.5)) * ppb;
			sp.width = w * ppb;
			sp.height = h * ppb;
			if (obs.orientation === 'down') sp.scale.y = -Math.abs(sp.scale.y);
			this.dynamicContainer.addChild(sp);
			this.dynamicNodes.push({ def: obs, sprite: sp, glow: null, spinSpeed: 0 });
			return;
		}

		if (obs.type === 'spikeStrip') {
			this.drawSpikeStrip(obs, theme, ppb);
			return;
		}

		if (obs.type === 'orbMine') {
			const r = obs.r ?? 0.65;
			const glow = new Sprite({ texture: this.bank.glowRadial, anchor: 0.5 });
			glow.blendMode = 'add';
			glow.alpha = 0.42;
			glow.tint = theme.hazardGlow;
			glow.width = r * 2.9 * ppb;
			glow.height = r * 2.9 * ppb;
			const sp = new Sprite({ texture: this.bank.sprites.obs_orb_mine, anchor: 0.5 });
			sp.width = r * 2.1 * ppb;
			sp.height = r * 2.1 * ppb;
			sp.x = obs.x * ppb;
			sp.y = (VIEWPORT_HEIGHT_BLOCKS - obs.y) * ppb;
			glow.x = sp.x;
			glow.y = sp.y;
			this.glowContainer.addChild(glow);
			this.dynamicContainer.addChild(sp);
			this.dynamicNodes.push({ def: obs, sprite: sp, glow, spinSpeed: 1.8 });
			return;
		}

		if (obs.type === 'starCoin') {
			const r = obs.r ?? 0.55;
			const glow = new Sprite({ texture: this.bank.glowRadial, anchor: 0.5 });
			glow.blendMode = 'add';
			glow.alpha = 0.45;
			glow.tint = 0xfde047;
			glow.width = r * 2.8 * ppb;
			glow.height = r * 2.8 * ppb;
			const sp = new Sprite({ texture: this.bank.sprites.obs_star_coin, anchor: 0.5 });
			sp.width = r * 2.1 * ppb;
			sp.height = r * 2.1 * ppb;
			sp.x = obs.x * ppb;
			sp.y = (VIEWPORT_HEIGHT_BLOCKS - obs.y) * ppb;
			glow.x = sp.x;
			glow.y = sp.y;
			this.glowContainer.addChild(glow);
			this.dynamicContainer.addChild(sp);
			this.diamondSprites.set(obs.id, sp);
			this.dynamicNodes.push({ def: obs, sprite: sp, glow, spinSpeed: 0 });
			return;
		}

		if (obs.type === 'saw' || obs.type === 'movingSaw') {
			const r = obs.r ?? 1;
			const key =
				theme.id === 'singularity'
					? 'obs_saw_void'
					: theme.id === 'lava-core'
						? 'obs_saw_plasma'
						: 'obs_saw_gear';
			const glow = new Sprite({ texture: this.bank.glowRadial, anchor: 0.5 });
			glow.blendMode = 'add';
			glow.alpha = 0.36;
			glow.tint = theme.hazardGlow;
			glow.width = r * 2.7 * ppb;
			glow.height = r * 2.7 * ppb;
			const sp = new Sprite({ texture: this.bank.sprites[key], anchor: 0.5 });
			sp.width = r * 2 * ppb;
			sp.height = r * 2 * ppb;
			sp.x = obs.x * ppb;
			sp.y = (VIEWPORT_HEIGHT_BLOCKS - obs.y) * ppb;
			glow.x = sp.x;
			glow.y = sp.y;
			this.glowContainer.addChild(glow);
			this.dynamicContainer.addChild(sp);
			this.dynamicNodes.push({
				def: obs,
				sprite: sp,
				glow,
				spinSpeed: obs.type === 'movingSaw' ? 3.8 : 2.6
			});
			return;
		}

		if (obs.type === 'diamond') {
			const r = obs.r ?? 0.45;
			const sp = new Sprite({ texture: this.bank.sprites.obs_diamond, anchor: 0.5 });
			sp.width = r * 2.1 * ppb;
			sp.height = r * 2.1 * ppb;
			sp.x = obs.x * ppb;
			sp.y = (VIEWPORT_HEIGHT_BLOCKS - obs.y) * ppb;
			this.dynamicContainer.addChild(sp);
			this.diamondSprites.set(obs.id, sp);
			this.dynamicNodes.push({ def: obs, sprite: sp, glow: null, spinSpeed: 0 });
			return;
		}

		if (obs.type === 'finishLine') {
			const sp = new Sprite({
				texture: this.bank.sprites.obs_finish_gate,
				anchor: { x: 0.5, y: 0 }
			});
			sp.x = obs.x * ppb;
			sp.y = 0;
			sp.width = (obs.w ?? 1) * ppb * 1.6;
			sp.height = VIEWPORT_HEIGHT_BLOCKS * ppb;
			this.dynamicContainer.addChild(sp);
			this.dynamicNodes.push({ def: obs, sprite: sp, glow: null, spinSpeed: 0 });
		}
	}

	private drawSpikeStrip(obs: ObstacleDef, theme: ThemePalette, ppb: number): void {
		const count = Math.max(1, Math.floor(obs.count ?? 3));
		const orient = obs.orientation ?? 'up';
		const isVert = orient === 'left' || orient === 'right';
		const totalW = obs.w ?? (isVert ? 0.85 : count * 0.72);
		const totalH = obs.h ?? (isVert ? count * 0.72 : 0.85);
		const toothSpan = (isVert ? totalH : totalW) / count;
		const g = this.levelStatic;

		for (let i = 0; i < count; i += 1) {
			let pts: number[];
			if (orient === 'up') {
				const x0 = (obs.x + i * toothSpan) * ppb;
				const x1 = x0 + toothSpan * ppb;
				const xm = (x0 + x1) * 0.5;
				const yBase = (VIEWPORT_HEIGHT_BLOCKS - obs.y) * ppb;
				const yTip = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + totalH)) * ppb;
				pts = [xm, yTip, x1, yBase, x0, yBase];
			} else if (orient === 'down') {
				const x0 = (obs.x + i * toothSpan) * ppb;
				const x1 = x0 + toothSpan * ppb;
				const xm = (x0 + x1) * 0.5;
				const yBase = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + totalH)) * ppb;
				const yTip = (VIEWPORT_HEIGHT_BLOCKS - obs.y) * ppb;
				pts = [xm, yTip, x1, yBase, x0, yBase];
			} else if (orient === 'right') {
				const y0 = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + i * toothSpan)) * ppb;
				const y1 = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + (i + 1) * toothSpan)) * ppb;
				const ym = (y0 + y1) * 0.5;
				const xBase = obs.x * ppb;
				const xTip = (obs.x + totalW) * ppb;
				pts = [xTip, ym, xBase, y0, xBase, y1];
			} else {
				const y0 = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + i * toothSpan)) * ppb;
				const y1 = (VIEWPORT_HEIGHT_BLOCKS - (obs.y + (i + 1) * toothSpan)) * ppb;
				const ym = (y0 + y1) * 0.5;
				const xBase = (obs.x + totalW) * ppb;
				const xTip = obs.x * ppb;
				pts = [xTip, ym, xBase, y0, xBase, y1];
			}
			g.poly(pts)
				.fill(theme.wallFill)
				.stroke({ width: 3, color: 0x05070c, alpha: 0.7 })
				.poly(pts)
				.stroke({ width: 1.8, color: theme.hazardGlow })
				.poly(pts)
				.stroke({ width: 0.8, color: 0xffffff, alpha: 0.82 });
		}
	}

	private drawSlope(obs: ObstacleDef, theme: ThemePalette, ppb: number): void {
		const tri = getSlope45WorldVertices(obs);
		const pts = [
			tri.ax * ppb,
			(VIEWPORT_HEIGHT_BLOCKS - tri.ay) * ppb,
			tri.bx * ppb,
			(VIEWPORT_HEIGHT_BLOCKS - tri.by) * ppb,
			tri.cx * ppb,
			(VIEWPORT_HEIGHT_BLOCKS - tri.cy) * ppb
		];
		const edgeCol = obs.slideable === false ? theme.hazardGlow : theme.wallStroke;
		const fillStyle = this.hexTexture
			? { texture: this.hexTexture, textureSpace: 'global' as const }
			: theme.wallFill;
		this.levelStatic
			.poly(pts)
			.fill(fillStyle)
			.stroke({ width: 5, color: 0x05070c, alpha: 0.65 })
			.poly(pts)
			.stroke({ width: 2, color: edgeCol })
			.poly(pts)
			.stroke({ width: 0.9, color: 0xffffff, alpha: 0.72 });
	}

	public setDiamondCollected(id: string, collected: boolean): void {
		const sp = this.diamondSprites.get(id);
		if (sp) sp.visible = !collected;
	}

	public resetDiamonds(): void {
		for (const sp of this.diamondSprites.values()) sp.visible = true;
	}

	public setCheckpoints(stack: readonly PracticeCheckpoint[]): void {
		if (!this.bank) return;
		while (this.flagSprites.length < stack.length) {
			const sp = new Sprite({
				texture: this.bank.sprites.obs_checkpoint_flag,
				anchor: { x: 0.3, y: 0.9 }
			});
			this.flagSprites.push(sp);
			this.flagContainer.addChild(sp);
		}
		const ppb = this.pixelsPerBlock;
		for (let i = 0; i < this.flagSprites.length; i += 1) {
			const sp = this.flagSprites[i];
			if (i < stack.length) {
				const cp = stack[i];
				sp.visible = true;
				sp.x = cp.x * ppb;
				sp.y = (VIEWPORT_HEIGHT_BLOCKS - cp.y) * ppb;
				sp.width = ppb * 0.7;
				sp.height = ppb * 0.95;
			} else {
				sp.visible = false;
			}
		}
	}

	public pushTrailCorner(worldX: number, worldY: number): void {
		this.trail?.pushCorner(worldX, worldY);
	}

	public resetTrail(worldX: number, worldY: number): void {
		this.trail?.reset(worldX, worldY);
		this.ghostWasAlive.fill(0);
		this.clearFx();
	}

	public clearFx(): void {
		this.particles?.clear();
		this.shardPool?.clear();
		this.shockwaveTime = 0;
		if (this.shockwaveSprite) this.shockwaveSprite.visible = false;
		this.shakeTime = 0;
	}

	public triggerShake(ampPx: number, durationSec: number): void {
		this.shakeAmp = Math.max(this.shakeAmp, ampPx);
		this.shakeTime = Math.max(this.shakeTime, durationSec);
	}

	public emitCrash(worldX: number, worldY: number, reducedFlash = false): void {
		const ppb = this.pixelsPerBlock;
		const screenX = (worldX - this.cameraLeftX) * ppb;
		const screenY = (VIEWPORT_HEIGHT_BLOCKS - worldY) * ppb;
		const tint = this.activeTheme?.accentColor ?? 0x68c3c9;
		this.particles?.emitCrashBurst(screenX, screenY, tint, reducedFlash ? 10 : 22);
		this.shardPool?.emitCrashBurst(screenX, screenY, tint, reducedFlash ? 5 : 14);
		if (this.shockwaveSprite) {
			this.shockwaveSprite.visible = true;
			this.shockwaveSprite.x = screenX;
			this.shockwaveSprite.y = screenY;
			this.shockwaveSprite.tint = tint;
			this.shockwaveSprite.alpha = reducedFlash ? 0.42 : 0.92;
			this.shockwaveSprite.width = ppb * 0.6;
			this.shockwaveSprite.height = ppb * 0.6;
			this.shockwaveReduced = reducedFlash;
			this.shockwaveTime = this.shockwaveDuration;
		}
	}

	private emitGhostCrash(worldX: number, worldY: number): void {
		const ppb = this.pixelsPerBlock;
		const screenX = (worldX - this.cameraLeftX) * ppb;
		const screenY = (VIEWPORT_HEIGHT_BLOCKS - worldY) * ppb;
		if (screenX < -80 || screenX > this.width + 80) return;
		this.particles?.emitCrashBurst(screenX, screenY, 0x94a3b8, 10);
		this.shardPool?.emitCrashBurst(screenX, screenY, 0xcbd5e1, 6);
	}

	public emitSlideSpark(worldX: number, worldY: number, dirY: number): void {
		const ppb = this.pixelsPerBlock;
		const screenX = (worldX - this.cameraLeftX) * ppb;
		const screenY = (VIEWPORT_HEIGHT_BLOCKS - worldY) * ppb;
		this.particles?.emitSlideSpark(
			screenX,
			screenY,
			dirY,
			this.activeTheme?.wallStroke ?? 0x68c3c9
		);
	}

	public emitDiamond(worldX: number, worldY: number): void {
		const ppb = this.pixelsPerBlock;
		const screenX = (worldX - this.cameraLeftX) * ppb;
		const screenY = (VIEWPORT_HEIGHT_BLOCKS - worldY) * ppb;
		this.particles?.emitDiamondBurst(screenX, screenY, 0x38f9ff);
	}

	public syncGhosts(
		positions: readonly { x: number; y: number; alive: boolean; angleRad: number }[]
	): void {
		const ppb = this.pixelsPerBlock;
		for (let i = 0; i < MAX_GHOSTS; i += 1) {
			const sp = this.ghostSprites[i];
			const g = positions[i];
			if (!g) {
				sp.visible = false;
				this.ghostWasAlive[i] = 0;
				continue;
			}
			if (!g.alive) {
				if (this.ghostWasAlive[i] === 1) {
					this.emitGhostCrash(this.ghostLastX[i], this.ghostLastY[i]);
				}
				this.ghostWasAlive[i] = 0;
				sp.visible = false;
				continue;
			}
			this.ghostWasAlive[i] = 1;
			this.ghostLastX[i] = g.x;
			this.ghostLastY[i] = g.y;
			sp.visible = true;
			sp.x = g.x * ppb;
			sp.y = (VIEWPORT_HEIGHT_BLOCKS - g.y) * ppb;
			sp.rotation = -g.angleRad;
		}
	}

	public getCameraLeftX(): number {
		return this.cameraLeftX;
	}

	public renderFrame(
		drawX: number,
		drawY: number,
		targetAngleRad: number,
		elapsedLevelTime: number,
		frameDt: number,
		playerVisible: boolean
	): void {
		if (this.destroyed) return;
		const ppb = this.pixelsPerBlock;
		this.cameraLeftX = drawX - this.lookaheadWidthBlocks * PLAYER_SCREEN_X_RATIO;

		let shakeX = 0;
		let shakeY = 0;
		if (this.shakeTime > 0) {
			this.shakeTime = Math.max(0, this.shakeTime - frameDt);
			const decay = this.shakeTime > 0 ? this.shakeAmp * (this.shakeTime / 0.2) : 0;
			shakeX = Math.sin(elapsedLevelTime * 95) * decay;
			shakeY = Math.cos(elapsedLevelTime * 113) * decay;
		}

		this.worldGroup.x = -this.cameraLeftX * ppb + shakeX;
		this.worldGroup.y = shakeY;

		for (let i = 0; i < this.stars.length; i += 1) {
			const st = this.stars[i];
			if (this.activeTheme?.parallaxStyle === 'embers') {
				const wrapX =
					(((st.nx * this.width - this.cameraLeftX * ppb * st.depth * 0.2) % this.width) +
						this.width) %
					this.width;
				const riseY =
					(((st.ny * this.height - elapsedLevelTime * (28 + st.depth * 54)) % this.height) +
						this.height) %
					this.height;
				st.sprite.x = wrapX;
				st.sprite.y = riseY;
			} else {
				const wrap =
					(((st.nx * this.width - this.cameraLeftX * ppb * st.depth * 0.12) % this.width) +
						this.width) %
					this.width;
				st.sprite.x = wrap;
				st.sprite.y = st.ny * this.height;
			}
		}

		if (this.activeTheme) {
			if (this.activeTheme.parallaxStyle === 'grid') {
				this.parallaxGrid.x = -((this.cameraLeftX * ppb * 0.25) % 64);
			} else if (this.activeTheme.parallaxStyle === 'void') {
				const w = this.width;
				for (let i = 0; i < this.speedLineSprites.length; i += 1) {
					const sl = this.speedLineSprites[i];
					const span = w + sl.len;
					sl.sprite.x =
						((((w - ((elapsedLevelTime * sl.speed + sl.phase) % span)) % span) + span) % span) -
						sl.len;
				}
			}
			// Subtle BPM-synced visual rim & player aura pulse (zero allocations)
			if (this.ceilGlow.length === 2) {
				const bpm = this.activeLevel?.bpm ?? 128;
				const wave = Math.cos((elapsedLevelTime * Math.PI * bpm) / 60);
				const beat = wave * wave * wave * wave;
				const base = this.activeTheme.parallaxStyle === 'embers' ? 0.32 : 0.18;
				const alpha = base + 0.16 * beat;
				this.ceilGlow[0].alpha = alpha;
				this.ceilGlow[1].alpha = alpha;
				if (this.playerGlow) {
					this.playerGlow.alpha = 0.48 + 0.14 * beat;
				}
			}
		}

		for (let i = 0; i < this.dynamicNodes.length; i += 1) {
			const node = this.dynamicNodes[i];
			if (node.spinSpeed !== 0) node.sprite.rotation = elapsedLevelTime * node.spinSpeed;
			if (node.def.type === 'movingSaw' && node.def.motion) {
				evalObstaclePos(node.def, elapsedLevelTime, this.evalScratch);
				const px = this.evalScratch.x * ppb;
				const py = (VIEWPORT_HEIGHT_BLOCKS - this.evalScratch.y) * ppb;
				node.sprite.x = px;
				node.sprite.y = py;
				if (node.glow) {
					node.glow.x = px;
					node.glow.y = py;
				}
			}
		}

		if (this.playerSprite && this.playerGlow) {
			this.playerSprite.visible = playerVisible;
			this.playerGlow.visible = playerVisible;
			const px = drawX * ppb;
			const py = (VIEWPORT_HEIGHT_BLOCKS - drawY) * ppb;
			this.playerSprite.x = px;
			this.playerSprite.y = py;
			this.playerGlow.x = px;
			this.playerGlow.y = py;
			const targetRot = -targetAngleRad;
			this.playerSprite.rotation +=
				(targetRot - this.playerSprite.rotation) * (1 - Math.exp(-frameDt / 0.014));
		}

		if (this.endlessMode && this.activeTheme && drawX + 60 > this.lastBoundaryEndX) {
			this.drawBoundarySpan(this.cameraLeftX - 24, drawX + 120, this.activeTheme, true);
		}
		this.trail?.sync(drawX, drawY, this.cameraLeftX, ppb);
		this.particles?.update(frameDt);
		this.shardPool?.update(frameDt);
		if (this.shockwaveSprite && this.shockwaveTime > 0) {
			this.shockwaveTime = Math.max(0, this.shockwaveTime - frameDt);
			if (this.shockwaveTime <= 0) {
				this.shockwaveSprite.visible = false;
			} else {
				const progress = 1 - this.shockwaveTime / this.shockwaveDuration;
				const eased = 1 - (1 - progress) * (1 - progress);
				const size = ppb * (0.5 + eased * 3.1);
				this.shockwaveSprite.width = size;
				this.shockwaveSprite.height = size;
				this.shockwaveSprite.alpha = (this.shockwaveReduced ? 0.42 : 0.92) * (1 - progress);
			}
		}
		this.host.app.renderer.render(this.host.app.stage);
	}

	private disposeSceneResources(): void {
		this.clearDynamicNodes();
		this.trail?.destroy();
		this.trail = null;
		this.trailTextures?.destroy();
		this.trailTextures = null;
		this.particles?.destroy();
		this.particles = null;
		this.shardPool?.destroy();
		this.shardPool = null;
		this.shockwaveSprite?.destroy();
		this.shockwaveSprite = null;
		if (this.bgTexture) {
			this.bgTexture.destroy(true);
			this.bgTexture = null;
		}
		if (this.hexTexture) {
			this.hexTexture.destroy(true);
			this.hexTexture = null;
		}
		this.bank?.destroy();
		this.bank = null;
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
		this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
		this.host.dispose();
		this.canvas.remove();
	}
}
