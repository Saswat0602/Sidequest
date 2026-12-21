import 'pixi.js/unsafe-eval';
import { Application, Ticker } from 'pixi.js';
import type { NebulaSimulation } from '#lib/games/nebula-dash/game/engine.js';
import { NEBULA_WORLD_H, NEBULA_WORLD_W } from '#lib/games/nebula-dash/game/types.js';
import {
	DAY_NEBULA_PALETTE,
	hexToPixiColor,
	NIGHT_NEBULA_PALETTE,
	type NebulaPalette
} from '#lib/games/nebula-dash/renderer/palette.js';
import { NebulaLayerRig } from '#lib/games/nebula-dash/renderer/pixi-layers.js';
import {
	createNebulaTextureBank,
	type NebulaTextureBank
} from '#lib/games/nebula-dash/renderer/sprites.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import type { GameRenderMetrics } from '#lib/platform/engine/types.js';

export interface NebulaSceneCallbacks {
	readonly onContextLost?: () => void;
	readonly onContextRestored?: () => void;
}

export class NebulaPixiScene {
	private readonly app = new Application();
	private bank: NebulaTextureBank | null = null;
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
	private readonly loading = new AbortController();
	private ownsRenderer = false;
	private initialized = false;
	private activeDrawCount = 0;
	private detachContextListeners: (() => void) | null = null;

	async init(
		host: HTMLElement,
		isNight: boolean,
		callbacks: NebulaSceneCallbacks = {}
	): Promise<void> {
		this.palette = isNight ? NIGHT_NEBULA_PALETTE : DAY_NEBULA_PALETTE;
		this.width = Math.max(320, host.clientWidth || 1280);
		this.height = Math.max(240, host.clientHeight || 720);

		try {
			await this.app.init({
				width: this.width,
				height: this.height,
				backgroundColor: this.palette.surround,
				antialias: true,
				autoStart: false,
				sharedTicker: false,
				preference: ['webgl', 'canvas'],
				resolution: getCappedDevicePixelRatio(),
				autoDensity: true
			});
			this.ownsRenderer = true;
			if (this.loading.signal.aborted) {
				this.disposeRenderer();
				return;
			}

			const bank = await createNebulaTextureBank(this.loading.signal);
			if (this.loading.signal.aborted) {
				bank.destroy();
				return;
			}
			this.bank = bank;
			const rig = new NebulaLayerRig(bank, this.palette);
			this.rig = rig;
			this.app.stage.addChild(rig.bgLayer, rig.worldLayer, rig.flashOverlay);
			this.mountCanvas(host, rig, callbacks);
			this.initialized = true;
			this.layoutWorld();
			this.setTickerActive(false);
		} catch (error: unknown) {
			if (this.loading.signal.aborted) return;
			this.destroy();
			throw error;
		}
	}

	private mountCanvas(
		host: HTMLElement,
		rig: NebulaLayerRig,
		callbacks: NebulaSceneCallbacks
	): void {
		const canvas = this.app.canvas;
		canvas.style.display = 'block';
		canvas.style.width = '100%';
		canvas.style.height = '100%';
		canvas.style.touchAction = 'none';
		canvas.setAttribute('aria-label', 'Nebula Dash Tactical Flight Corridor');

		const handleLost = (e: Event): void => {
			e.preventDefault();
			callbacks.onContextLost?.();
		};
		const handleRestored = (): void => {
			rig.drawCorridor(this.palette);
			callbacks.onContextRestored?.();
		};
		canvas.addEventListener('webglcontextlost', handleLost);
		canvas.addEventListener('webglcontextrestored', handleRestored);
		this.detachContextListeners = () => {
			canvas.removeEventListener('webglcontextlost', handleLost);
			canvas.removeEventListener('webglcontextrestored', handleRestored);
		};

		host.appendChild(canvas);
	}

	setTickerActive(active: boolean): void {
		if (!this.initialized) return;
		if (active) {
			Ticker.system.start();
			return;
		}
		Ticker.system.autoStart = false;
		Ticker.system.stop();
		Ticker.shared.autoStart = false;
		Ticker.shared.stop();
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

	resize(width: number, height: number): void {
		if (!this.initialized) return;
		this.width = Math.max(320, width);
		this.height = Math.max(240, height);
		this.app.renderer.resolution = getCappedDevicePixelRatio();
		this.app.renderer.resize(this.width, this.height);
		this.layoutWorld();
	}

	private layoutWorld(): void {
		const topPad = this.width < 640 ? 112 : 48;
		const botPad = 14;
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

	screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
		const canvas = this.getCanvas();
		if (!canvas) return null;
		const rect = canvas.getBoundingClientRect();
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
		if (!this.initialized || !this.rig) return;

		this.rig.updateBackdrop(this.width, this.height, dt, sim, this.palette);
		this.activeDrawCount = this.rig.syncSimulation(sim, alpha, this.palette);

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
		fl.clear();
		if (this.flashAlpha > 0.01) {
			fl.rect(0, 0, this.width, this.height).fill({
				color: this.flashColor,
				alpha: this.flashAlpha
			});
			this.flashAlpha *= Math.exp(-7 * dt);
		} else {
			this.flashAlpha = 0;
		}

		this.app.renderer.render(this.app.stage);
	}

	getRenderMetrics(): GameRenderMetrics {
		return {
			drawCalls: Math.max(1, Math.ceil(this.activeDrawCount / 6)),
			geometries: 12,
			textures: this.bank ? 24 : 0
		};
	}

	destroy(): void {
		this.loading.abort();
		this.disposeRenderer();
	}

	private disposeRenderer(): void {
		if (!this.ownsRenderer) return;
		this.ownsRenderer = false;
		this.setTickerActive(false);
		this.initialized = false;
		this.detachContextListeners?.();
		this.detachContextListeners = null;
		this.rig = null;
		const bank = this.bank;
		this.bank = null;
		try {
			this.app.destroy(true, { children: true, context: true });
		} finally {
			bank?.destroy();
		}
	}
}
