import { requestGameFrame, retireGameFrame } from '#lib/platform/engine/runtime-resources.js';
import type {
	SwArrowItem,
	SwColorItem,
	SwTrailItem
} from '#lib/games/space-waves/progression/types.js';
import {
	createSwSpriteDataUri,
	type SwArrowSpriteKey
} from '#lib/games/space-waves/renderer/svg-defs.js';
import { drawTrailPattern } from '#lib/games/space-waves/renderer/trail-styles.js';

export type SwPreviewStatus =
	| { readonly kind: 'selected' }
	| { readonly kind: 'owned' }
	| { readonly kind: 'free' }
	| { readonly kind: 'shop'; readonly cost: number }
	| { readonly kind: 'level'; readonly unlockLevel: number };

export interface SwPreviewState {
	readonly arrow: SwArrowItem;
	readonly trail: SwTrailItem;
	readonly color: SwColorItem;
	readonly status: SwPreviewStatus;
	readonly captionOverride?: string;
}

const LOGICAL_W = 192;
const LOGICAL_H = 148;
const TILE_W = 128;
const TILE_H = 26;

const IMAGE_CACHE = new Map<SwArrowSpriteKey, HTMLImageElement>();

function getCachedArrowImage(key: SwArrowSpriteKey): HTMLImageElement {
	const existing = IMAGE_CACHE.get(key);
	if (existing) return existing;
	const img = new Image();
	img.decoding = 'async';
	img.src = createSwSpriteDataUri(key);
	IMAGE_CACHE.set(key, img);
	return img;
}

function formatStatusLabel(status: SwPreviewStatus): string {
	switch (status.kind) {
		case 'selected':
			return 'SELECTED';
		case 'owned':
			return 'OWNED';
		case 'free':
			return 'FREE';
		case 'shop':
			return 'BUY IT FROM THE SHOP';
		case 'level':
			return `UNLOCKS AT LV.${status.unlockLevel}`;
	}
}

/**
 * Lightweight animated Canvas 2D preview stage showing the active/hovered Arrow,
 * scrolling diagonal Trail style, and Color swatch inside `SKIN` and `SHOP`.
 * Immediately cancels its `requestAnimationFrame` loop when hidden or destroyed.
 */
export class SpaceWavesPreview {
	public readonly root: HTMLDivElement;
	private readonly canvas: HTMLCanvasElement;
	private readonly ctx: CanvasRenderingContext2D | null;
	private readonly caption: HTMLDivElement;
	private readonly patternCanvas: HTMLCanvasElement;
	private readonly patternCtx: CanvasRenderingContext2D | null;

	private state: SwPreviewState | null = null;
	private lastPatternKey = '';
	private rafId = 0;
	private lastTimeMs = 0;
	private scrollPx = 0;
	private visible = false;
	private destroyed = false;

	constructor() {
		this.root = document.createElement('div');
		this.root.className = 'sw-preview-stage';
		this.root.dataset.testid = 'sw-preview-stage';

		const dpr = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2);
		this.canvas = document.createElement('canvas');
		this.canvas.width = Math.round(LOGICAL_W * dpr);
		this.canvas.height = Math.round(LOGICAL_H * dpr);
		this.canvas.style.width = `${LOGICAL_W}px`;
		this.canvas.style.height = `${LOGICAL_H}px`;
		this.canvas.className = 'sw-preview-canvas';
		this.ctx = this.canvas.getContext('2d');
		if (this.ctx) this.ctx.scale(dpr, dpr);

		this.patternCanvas = document.createElement('canvas');
		this.patternCanvas.width = TILE_W;
		this.patternCanvas.height = TILE_H;
		this.patternCtx = this.patternCanvas.getContext('2d');

		this.caption = document.createElement('div');
		this.caption.className = 'sw-preview-caption';
		this.caption.dataset.testid = 'sw-preview-caption';
		this.caption.textContent = 'SELECTED';

		this.root.append(this.canvas, this.caption);
	}

	private rebuildPatternIfNeeded(state: SwPreviewState): void {
		if (!this.patternCtx) return;
		const key = `${state.trail.style}|${state.color.css}`;
		if (key === this.lastPatternKey) return;
		this.lastPatternKey = key;
		const solidColor = state.color.gradientStops ? undefined : state.color.css;
		drawTrailPattern(
			this.patternCtx,
			state.trail.style,
			TILE_W,
			TILE_H,
			solidColor,
			state.color.gradientStops
		);
	}

	public setState(state: SwPreviewState): void {
		this.state = state;
		this.rebuildPatternIfNeeded(state);
		this.caption.textContent = state.captionOverride ?? formatStatusLabel(state.status);
		this.caption.dataset.kind = state.status.kind;
		this.drawFrame();
	}

	public start(): void {
		if (this.destroyed || this.visible) return;
		this.visible = true;
		this.lastTimeMs = performance.now();
		this.schedule();
	}

	public stop(): void {
		this.visible = false;
		if (this.rafId !== 0) {
			const id = this.rafId;
			this.rafId = 0;
			cancelAnimationFrame(id);
			retireGameFrame(id);
		}
	}

	private schedule(): void {
		if (!this.visible || this.destroyed || this.rafId !== 0) return;
		this.rafId = requestGameFrame(this.tick);
	}

	private readonly tick = (nowMs: number): void => {
		this.rafId = 0;
		if (!this.visible || this.destroyed) return;
		const dt = Math.min(Math.max((nowMs - this.lastTimeMs) / 1000, 0), 0.05);
		this.lastTimeMs = nowMs;
		this.scrollPx = (this.scrollPx + dt * 96) % TILE_W;
		this.drawFrame();
		this.schedule();
	};

	private drawFrame(): void {
		const ctx = this.ctx;
		const state = this.state;
		if (!ctx || !state) return;

		ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

		// Subtle radial backdrop behind the flying arrow
		const cx = LOGICAL_W * 0.56;
		const cy = LOGICAL_H * 0.44;
		const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
		glow.addColorStop(0, `${state.color.gradientStops?.[1] ?? state.color.css}55`);
		glow.addColorStop(1, 'rgba(0,0,0,0)');
		ctx.fillStyle = glow;
		ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

		// Diagonal animated trail ribbon behind the arrow
		ctx.save();
		ctx.translate(cx, cy);
		ctx.rotate(-Math.PI / 4);
		ctx.globalAlpha = state.trail.alpha;
		const trailLen = 104;
		const startX = -trailLen - 6;
		const halfH = state.trail.style === 'plasma' ? 14 : state.trail.style === 'double' ? 13 : 11;
		if (state.trail.style === 'tapered') {
			ctx.beginPath();
			ctx.moveTo(startX, -2);
			ctx.lineTo(-6, -halfH);
			ctx.lineTo(-6, halfH);
			ctx.lineTo(startX, 2);
			ctx.closePath();
			ctx.clip();
		} else {
			ctx.beginPath();
			ctx.rect(startX, -halfH, trailLen, halfH * 2);
			ctx.clip();
		}
		for (let ox = startX - TILE_W + this.scrollPx; ox < 0; ox += TILE_W) {
			ctx.drawImage(this.patternCanvas, ox, -halfH, TILE_W, halfH * 2);
		}
		ctx.restore();

		// Arrow silhouette with crisp tilt
		const img = getCachedArrowImage(state.arrow.spriteKey);
		if (img.complete && img.naturalWidth > 0) {
			ctx.save();
			ctx.translate(cx, cy);
			ctx.rotate(-Math.PI / 4);
			ctx.drawImage(img, -28, -28, 56, 56);
			ctx.restore();
		}
	}

	public destroy(): void {
		if (this.destroyed) return;
		this.stop();
		this.destroyed = true;
		this.root.remove();
	}
}
