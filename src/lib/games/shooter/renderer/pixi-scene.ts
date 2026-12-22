import { Graphics } from 'pixi.js';
import type { ShooterArenaDef, ShooterSnapshot } from '#lib/games/shooter/game/types.js';
import { ShooterActorSprites } from '#lib/games/shooter/renderer/pixi-actors.js';
import { drawArenaStatic } from '#lib/games/shooter/renderer/pixi-arena.js';
import {
	DAY_SHOOTER_PALETTE,
	NIGHT_SHOOTER_PALETTE,
	type ShooterPalette
} from '#lib/games/shooter/renderer/pixi-palette.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import { PixiHost } from '#lib/platform/engine/pixi-host.js';
import type { GameRenderMetrics } from '#lib/platform/engine/types.js';
import {
	observeWebGLContext,
	type WebGLContextCallbacks
} from '#lib/platform/engine/webgl-context.js';

export class ShooterPixiScene {
	private readonly pixi = new PixiHost(() => this.actors.destroyTextures());
	private readonly app = this.pixi.app;
	private readonly staticLayer = new Graphics();
	private readonly actors = new ShooterActorSprites();
	private arena: ShooterArenaDef | null = null;
	private palette: ShooterPalette = NIGHT_SHOOTER_PALETTE;
	private width = 1280;
	private height = 720;
	private camX = 0;
	private camY = 0;
	private camScale = 1;
	private camInitialized = false;
	private shakeTime = 0;
	private shakeMag = 0;
	private muzzleFlashTime = 0;
	private muzzleFlashMax = 0.065;
	private initialized = false;
	private activeEntityCount = 0;
	private webglContext: ReturnType<typeof observeWebGLContext> | null = null;

	constructor() {
		this.app.stage.addChild(this.staticLayer, this.actors.root);
	}

	async init(
		host: HTMLElement,
		isNight: boolean,
		callbacks: WebGLContextCallbacks = {}
	): Promise<void> {
		this.palette = isNight ? NIGHT_SHOOTER_PALETTE : DAY_SHOOTER_PALETTE;
		this.width = Math.max(320, host.clientWidth || 1280);
		this.height = Math.max(240, host.clientHeight || 720);

		const ready = await this.pixi.init({
			width: this.width,
			height: this.height,
			backgroundColor: this.palette.background,
			antialias: true,
			preference: ['webgl', 'canvas'],
			resolution: getCappedDevicePixelRatio(),
			autoDensity: true
		});

		if (!ready || this.pixi.signal.aborted) return;

		const canvas = this.app.canvas;
		canvas.style.display = 'block';
		canvas.style.width = '100%';
		canvas.style.height = '100%';
		canvas.style.touchAction = 'none';
		canvas.setAttribute('aria-label', 'Shooter Tactical Arena');

		this.webglContext = observeWebGLContext(canvas, {
			...callbacks,
			onContextRestored: () => {
				this.resize(this.width, this.height);
				this.actors.refreshTextures(this.app.renderer, this.palette);
				this.redrawStaticArena();
				callbacks.onContextRestored?.();
			}
		});

		host.appendChild(canvas);
		this.initialized = true;
		if (!this.isContextLost()) this.actors.refreshTextures(this.app.renderer, this.palette);
		if (this.arena) this.redrawStaticArena();
	}

	setTickerActive(active: boolean): void {
		this.pixi.setTickerActive(active);
	}

	getCanvas(): HTMLCanvasElement | null {
		return this.initialized ? this.app.canvas : null;
	}

	isContextLost(): boolean {
		return this.webglContext?.isLost() ?? false;
	}

	setTheme(isNight: boolean): void {
		const palette = isNight ? NIGHT_SHOOTER_PALETTE : DAY_SHOOTER_PALETTE;
		if (palette === this.palette) return;
		this.palette = palette;
		if (!this.initialized) return;
		this.app.renderer.background.color = this.palette.background;
		if (!this.isContextLost()) this.actors.refreshTextures(this.app.renderer, this.palette);
		if (this.arena) this.redrawStaticArena();
	}

	setArena(arena: ShooterArenaDef): void {
		this.arena = arena;
		this.camInitialized = false;
		this.muzzleFlashTime = 0;
		this.actors.sparks.clear();
		if (this.initialized) this.redrawStaticArena();
	}

	resize(width: number, height: number): void {
		this.width = Math.max(320, Math.round(width));
		this.height = Math.max(240, Math.round(height));
		if (this.initialized && !this.isContextLost()) {
			this.app.renderer.resize(this.width, this.height);
		}
	}

	triggerShake(mag: number, durationSec = 0.14): void {
		this.shakeMag = Math.max(this.shakeMag, mag);
		this.shakeTime = Math.max(this.shakeTime, durationSec);
	}

	triggerMuzzleFlash(durationSec = 0.065): void {
		this.muzzleFlashMax = durationSec;
		this.muzzleFlashTime = durationSec;
	}

	emitSparks(x: number, y: number, count: number, speed: number, colorHex: number): void {
		this.actors.sparks.emitBurst(x, y, count, speed, colorHex);
	}

	screenToWorld(clientX: number, clientY: number, out: { x: number; y: number }): void {
		if (!this.initialized) return;
		const rect = this.app.canvas.getBoundingClientRect();
		const localX = clientX - rect.left;
		const localY = clientY - rect.top;
		out.x = this.camX + localX / (this.camScale || 1);
		out.y = this.camY + localY / (this.camScale || 1);
	}

	render(snap: ShooterSnapshot, alpha: number, dt: number, shakeAllowed: boolean): void {
		if (!this.initialized || this.isContextLost()) return;
		const arena = snap.arena;
		if (this.arena?.id !== arena.id) {
			this.arena = arena;
			this.redrawStaticArena();
		}

		const px = snap.player.prevX + (snap.player.x - snap.player.prevX) * alpha;
		const py = snap.player.prevY + (snap.player.y - snap.player.prevY) * alpha;
		this.updateCamera(snap, px, py, arena, dt, shakeAllowed);
		if (this.muzzleFlashTime > 0) this.muzzleFlashTime = Math.max(0, this.muzzleFlashTime - dt);

		const flashRatio = this.muzzleFlashMax > 0 ? this.muzzleFlashTime / this.muzzleFlashMax : 0;
		this.activeEntityCount = this.actors.update(snap, alpha, dt, px, py, this.palette, flashRatio);
		this.app.render();
	}

	private updateCamera(
		snap: ShooterSnapshot,
		px: number,
		py: number,
		arena: ShooterArenaDef,
		dt: number,
		shakeAllowed: boolean
	): void {
		const fitScale = Math.min((this.width - 24) / arena.width, (this.height - 24) / arena.height);
		const tacticalScale =
			this.width < 768
				? Math.max(fitScale, Math.min(0.88, this.width / 540))
				: Math.max(fitScale, Math.min(1.1, this.width / 1060));
		this.camScale = tacticalScale;

		const inPlay = snap.summary.phase === 'playing' || snap.summary.phase === 'wave-clear';
		const lookX = inPlay ? (snap.player.aimX - px) * 0.1 : 0;
		const lookY = inPlay ? (snap.player.aimY - py) * 0.1 : 0;
		const viewW = this.width / this.camScale;
		const viewH = this.height / this.camScale;
		let targetX = viewW >= arena.width ? (arena.width - viewW) * 0.5 : px + lookX - viewW * 0.5;
		let targetY = viewH >= arena.height ? (arena.height - viewH) * 0.5 : py + lookY - viewH * 0.5;
		if (viewW < arena.width) targetX = Math.max(0, Math.min(arena.width - viewW, targetX));
		if (viewH < arena.height) targetY = Math.max(0, Math.min(arena.height - viewH, targetY));

		if (!this.camInitialized || dt <= 0) {
			this.camX = targetX;
			this.camY = targetY;
			this.camInitialized = true;
		} else {
			const follow = 1 - Math.exp(-10 * dt);
			this.camX += (targetX - this.camX) * follow;
			this.camY += (targetY - this.camY) * follow;
		}

		let sx = 0;
		let sy = 0;
		if (this.shakeTime > 0) {
			this.shakeTime = Math.max(0, this.shakeTime - dt);
			if (shakeAllowed) {
				const intensity = this.shakeMag * (this.shakeTime / 0.14);
				sx = (Math.random() * 2 - 1) * intensity;
				sy = (Math.random() * 2 - 1) * intensity;
			}
			if (this.shakeTime === 0) this.shakeMag = 0;
		}

		this.app.stage.scale.set(this.camScale, this.camScale);
		this.app.stage.position.set(
			-(this.camX + sx) * this.camScale,
			-(this.camY + sy) * this.camScale
		);
	}

	private redrawStaticArena(): void {
		if (!this.arena) return;
		drawArenaStatic(this.staticLayer, this.arena, this.palette);
	}

	getMetrics(): GameRenderMetrics {
		return { drawCalls: 2, geometries: this.activeEntityCount, textures: 2 };
	}

	destroy(): void {
		this.initialized = false;
		this.webglContext?.dispose();
		this.webglContext = null;
		this.pixi.dispose();
	}
}
