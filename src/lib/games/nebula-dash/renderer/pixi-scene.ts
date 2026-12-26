import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { NEBULA_WORLD_H, NEBULA_WORLD_W } from '#lib/games/nebula-dash/game/types.js';
import {
	DAY_NEBULA_PALETTE,
	hexToPixiColor,
	NIGHT_NEBULA_PALETTE,
	type NebulaPalette
} from '#lib/games/nebula-dash/renderer/palette.js';
import { NebulaLayerRig } from '#lib/games/nebula-dash/renderer/pixi-layers.js';
import { acquireCombatLabelFont } from '#lib/games/nebula-dash/renderer/pixi-labels.js';
import {
	createNebulaTextureBank,
	type NebulaTextureBank
} from '#lib/games/nebula-dash/renderer/sprites.js';
import type { ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import { PixiHost } from '#lib/platform/engine/pixi-host.js';
import {
	observeWebGLContext,
	type WebGLContextCallbacks
} from '#lib/platform/engine/webgl-context.js';

export class NebulaPixiScene {
	private readonly pixi = new PixiHost(() => {
		try {
			this.bank?.destroy();
		} finally {
			this.bank = null;
			this.releaseLabelFont?.();
			this.releaseLabelFont = null;
		}
	});
	private readonly app = this.pixi.app;
	private bank: NebulaTextureBank | null = null;
	private releaseLabelFont: (() => void) | null = null;
	private rig: NebulaLayerRig | null = null;
	private palette: NebulaPalette = NIGHT_NEBULA_PALETTE;
	private width = 1280;
	private height = 720;
	private worldScale = 1;
	private worldOffsetX = 0;
	private worldOffsetY = 0;
	private shakeTime = 0;
	private shakeMag = 0;
	private flashAlpha = 0;
	private flashColor = 0x68c3c9;
	private initialized = false;
	private canvasRect: DOMRect | null = null;
	private webglContext: ReturnType<typeof observeWebGLContext> | null = null;

	async init(
		host: HTMLElement,
		isNight: boolean,
		callbacks: WebGLContextCallbacks = {}
	): Promise<void> {
		this.palette = isNight ? NIGHT_NEBULA_PALETTE : DAY_NEBULA_PALETTE;
		this.width = Math.max(320, host.clientWidth || 1280);
		this.height = Math.max(240, host.clientHeight || 720);
		const dpr = getCappedDevicePixelRatio();

		const ready = await this.pixi.init({
			width: this.width,
			height: this.height,
			backgroundColor: this.palette.surround,
			antialias: dpr < 1.5,
			preference: ['webgl', 'canvas'],
			resolution: dpr,
			autoDensity: true
		});
		if (!ready || this.pixi.signal.aborted) return;
		try {
			this.webglContext = observeWebGLContext(this.app.canvas, {
				...callbacks,
				onContextRestored: () => {
					this.resize(this.width, this.height);
					this.rig?.drawCorridor(this.palette);
					callbacks.onContextRestored?.();
				}
			});

			const bank = await createNebulaTextureBank(this.pixi.signal);
			if (this.pixi.signal.aborted) {
				bank.destroy();
				return;
			}
			this.bank = bank;
			this.releaseLabelFont = acquireCombatLabelFont();
			const rig = new NebulaLayerRig(bank, this.palette);
			this.rig = rig;
			this.app.stage.addChild(rig.bgLayer, rig.worldLayer, rig.flashOverlay);
			this.mountCanvas(host);
			this.initialized = true;
			this.layoutWorld();
		} catch (error: unknown) {
			if (this.pixi.signal.aborted) return;
			this.destroy();
			throw error;
		}
	}

	private mountCanvas(host: HTMLElement): void {
		const canvas = this.app.canvas;
		canvas.style.display = 'block';
		canvas.style.width = '100%';
		canvas.style.height = '100%';
		canvas.style.touchAction = 'none';
		canvas.setAttribute('aria-label', 'Nebula Dash Tactical Flight Corridor');

		host.appendChild(canvas);
		this.refreshCanvasRect();
	}

	private refreshCanvasRect(): void {
		if (this.initialized) {
			this.canvasRect = this.app.canvas.getBoundingClientRect();
		} else {
			this.canvasRect = null;
		}
	}

	isContextLost(): boolean {
		return this.webglContext?.isLost() ?? false;
	}

	setTickerActive(active: boolean): void {
		this.pixi.setTickerActive(active);
	}

	getCanvas(): HTMLCanvasElement | null {
		return this.initialized ? this.app.canvas : null;
	}

	setTheme(isNight: boolean): void {
		this.palette = isNight ? NIGHT_NEBULA_PALETTE : DAY_NEBULA_PALETTE;
		if (!this.initialized) return;
		this.app.renderer.background.color = this.palette.surround;
		this.rig?.applyPalette(this.palette);
	}

	async setSkin(skinId: ShipSkinId): Promise<void> {
		if (!this.initialized || !this.bank) return;
		const replaced = await this.bank.applySkin(skinId, this.pixi.signal);
		if (replaced.length === 0 || !this.bank || this.pixi.signal.aborted) return;
		this.rig?.rebindPlayerTextures();
		this.bank.releaseTextures(replaced);
	}

	resize(width: number, height: number): void {
		if (!this.initialized) return;
		this.width = Math.max(320, width);
		this.height = Math.max(240, height);
		if (this.isContextLost()) return;
		this.app.renderer.resolution = getCappedDevicePixelRatio();
		this.app.renderer.resize(this.width, this.height);
		this.layoutWorld();
		this.refreshCanvasRect();
	}

	private layoutWorld(): void {
		const isMobile = this.width < 640;
		const topPad = isMobile ? 116 : 84;
		const botPad = isMobile ? 68 : 14;
		const usableH = Math.max(200, this.height - topPad - botPad);
		const usableW = Math.max(240, this.width - 16);
		this.worldScale = Math.min(usableW / NEBULA_WORLD_W, usableH / NEBULA_WORLD_H);
		this.worldOffsetX = (this.width - NEBULA_WORLD_W * this.worldScale) * 0.5;
		this.worldOffsetY = topPad + (usableH - NEBULA_WORLD_H * this.worldScale) * 0.5;
		if (this.rig) {
			this.rig.worldLayer.scale.set(this.worldScale);
			this.rig.worldLayer.position.set(this.worldOffsetX, this.worldOffsetY);
		}
	}

	getWorldOffsetX(): number {
		return this.worldOffsetX;
	}

	setGhostPose(
		active: boolean,
		x: number,
		y: number,
		tilt: number,
		spriteKey: import('#lib/games/nebula-dash/game/types.js').SpriteKey
	): void {
		this.rig?.syncGhost(active, x, y, tilt, spriteKey);
	}

	screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
		const canvas = this.getCanvas();
		if (!canvas) return null;
		const rect =
			this.canvasRect && this.canvasRect.width > 0
				? this.canvasRect
				: (this.canvasRect = canvas.getBoundingClientRect());
		const lx = clientX - rect.left;
		const ly = clientY - rect.top;
		const inv = this.worldScale > 0 ? 1 / this.worldScale : 1;
		return {
			x: Math.max(0, Math.min(NEBULA_WORLD_W, (lx - this.worldOffsetX) * inv)),
			y: Math.max(0, Math.min(NEBULA_WORLD_H, (ly - this.worldOffsetY) * inv))
		};
	}

	addEffects(
		shakeMag: number,
		shakeDuration: number,
		flashAlpha: number,
		flashHex: string,
		allowShake: boolean
	): void {
		if (allowShake && shakeMag > this.shakeMag) {
			this.shakeMag = Math.min(18, shakeMag);
			this.shakeTime = Math.max(this.shakeTime, shakeDuration);
		}
		if (flashAlpha > this.flashAlpha) {
			this.flashAlpha = Math.min(0.45, flashAlpha);
			this.flashColor = hexToPixiColor(flashHex);
		}
	}

	render(sim: NebulaSimulation, alpha: number, dt: number): void {
		if (!this.initialized || !this.rig || this.isContextLost()) return;

		this.rig.updateBackdrop(this.width, this.height, dt, sim, this.palette);
		this.rig.syncSimulation(sim, alpha, this.palette);

		let sx = 0;
		let sy = 0;
		if (this.shakeTime > 0 && this.shakeMag > 0.1) {
			this.shakeTime = Math.max(0, this.shakeTime - dt);
			const decay = Math.exp(-10 * dt);
			this.shakeMag *= decay;
			const phase = sim.simTime * 68;
			sx = Math.sin(phase) * this.shakeMag;
			sy = Math.cos(phase * 1.3) * this.shakeMag;
		} else {
			this.shakeMag = 0;
		}
		this.rig.worldLayer.position.set(this.worldOffsetX + sx, this.worldOffsetY + sy);

		const fl = this.rig.flashOverlay;
		if (this.flashAlpha > 0.01) {
			fl.visible = true;
			fl.width = this.width;
			fl.height = this.height;
			fl.tint = this.flashColor;
			fl.alpha = this.flashAlpha;
			this.flashAlpha *= Math.exp(-7 * dt);
		} else {
			fl.visible = false;
			this.flashAlpha = 0;
		}

		this.app.renderer.render(this.app.stage);
	}

	destroy(): void {
		this.initialized = false;
		this.canvasRect = null;
		this.webglContext?.dispose();
		this.webglContext = null;
		this.rig = null;
		this.pixi.dispose();
	}
}
