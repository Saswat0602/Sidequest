import 'pixi.js/unsafe-eval';
import { Application, Graphics, Ticker } from 'pixi.js';
import type { ShooterArenaDef, ShooterSnapshot } from '#lib/games/shooter/game/types.js';
import { drawArenaStatic } from '#lib/games/shooter/renderer/pixi-arena.js';
import {
	drawBarrelEntity,
	drawDynamicReticle,
	drawEnemyActor,
	drawExplosionShockwave,
	drawPickupEntity,
	drawPlayerActor,
	drawProjectileBolt
} from '#lib/games/shooter/renderer/pixi-entities.js';
import {
	DAY_SHOOTER_PALETTE,
	NIGHT_SHOOTER_PALETTE,
	ShooterSparkPool,
	type ShooterPalette
} from '#lib/games/shooter/renderer/pixi-palette.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import type { GameRenderMetrics } from '#lib/platform/engine/types.js';

export interface ShooterSceneCallbacks {
	readonly onContextLost?: () => void;
	readonly onContextRestored?: () => void;
}

export class ShooterPixiScene {
	private readonly app = new Application();
	private readonly staticLayer = new Graphics();
	private readonly dynamicLayer = new Graphics();
	private readonly sparks = new ShooterSparkPool();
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
	private destroyed = false;
	private activeEntityCount = 0;
	private detachContextListeners: (() => void) | null = null;

	async init(
		host: HTMLElement,
		isNight: boolean,
		callbacks: ShooterSceneCallbacks = {}
	): Promise<void> {
		this.palette = isNight ? NIGHT_SHOOTER_PALETTE : DAY_SHOOTER_PALETTE;
		this.width = Math.max(320, host.clientWidth || 1280);
		this.height = Math.max(240, host.clientHeight || 720);

		await this.app.init({
			width: this.width,
			height: this.height,
			backgroundColor: this.palette.background,
			antialias: true,
			autoStart: false,
			sharedTicker: false,
			preference: ['webgl', 'canvas'],
			resolution: getCappedDevicePixelRatio(),
			autoDensity: true
		});

		if (this.destroyed) {
			this.initialized = true;
			this.destroy();
			return;
		}

		const canvas = this.app.canvas;
		canvas.style.display = 'block';
		canvas.style.width = '100%';
		canvas.style.height = '100%';
		canvas.style.touchAction = 'none';
		canvas.setAttribute('aria-label', 'Shooter Tactical Arena');

		const handleLost = (e: Event): void => {
			e.preventDefault();
			callbacks.onContextLost?.();
		};
		const handleRestored = (): void => {
			if (this.arena) this.redrawStaticArena();
			callbacks.onContextRestored?.();
		};
		canvas.addEventListener('webglcontextlost', handleLost);
		canvas.addEventListener('webglcontextrestored', handleRestored);
		this.detachContextListeners = () => {
			canvas.removeEventListener('webglcontextlost', handleLost);
			canvas.removeEventListener('webglcontextrestored', handleRestored);
		};

		this.app.stage.addChild(this.staticLayer);
		this.app.stage.addChild(this.dynamicLayer);
		host.appendChild(canvas);
		this.initialized = true;
		this.setTickerActive(false);
		if (this.arena) this.redrawStaticArena();
	}

	setTickerActive(active: boolean): void {
		if (this.destroyed || !this.initialized) return;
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
		this.palette = isNight ? NIGHT_SHOOTER_PALETTE : DAY_SHOOTER_PALETTE;
		if (!this.initialized) return;
		this.app.renderer.background.color = this.palette.background;
		if (this.arena) this.redrawStaticArena();
	}

	setArena(arena: ShooterArenaDef): void {
		this.arena = arena;
		this.camInitialized = false;
		this.muzzleFlashTime = 0;
		this.sparks.clear();
		if (this.initialized) this.redrawStaticArena();
	}

	resize(width: number, height: number): void {
		this.width = Math.max(320, Math.round(width));
		this.height = Math.max(240, Math.round(height));
		if (this.initialized) {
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
		this.sparks.emitBurst(x, y, count, speed, colorHex);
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
		if (!this.initialized) return;
		const arena = snap.arena;
		if (this.arena?.id !== arena.id) {
			this.arena = arena;
			this.redrawStaticArena();
		}

		const px = snap.player.prevX + (snap.player.x - snap.player.prevX) * alpha;
		const py = snap.player.prevY + (snap.player.y - snap.player.prevY) * alpha;
		this.updateCamera(snap, px, py, arena, dt, shakeAllowed);
		if (this.muzzleFlashTime > 0) this.muzzleFlashTime = Math.max(0, this.muzzleFlashTime - dt);

		const g = this.dynamicLayer;
		const p = this.palette;
		g.clear();
		let entities = 1;

		for (let i = 0; i < snap.pickups.length; i++) {
			const pk = snap.pickups[i];
			if (!pk.active) continue;
			entities += 1;
			drawPickupEntity(g, pk, p);
		}

		for (let i = 0; i < snap.barrels.length; i++) {
			const b = snap.barrels[i];
			if (!b.active) continue;
			entities += 1;
			drawBarrelEntity(g, b, p);
		}

		for (let i = 0; i < snap.explosions.length; i++) {
			const exp = snap.explosions[i];
			if (!exp.active) continue;
			drawExplosionShockwave(g, exp);
		}

		for (let i = 0; i < snap.beams.length; i++) {
			const beam = snap.beams[i];
			if (!beam.active) continue;
			g.moveTo(beam.x1, beam.y1)
				.lineTo(beam.x2, beam.y2)
				.stroke({ width: 7 * beam.lifeRatio, color: beam.colorHex, alpha: beam.lifeRatio * 0.95 });
			g.moveTo(beam.x1, beam.y1)
				.lineTo(beam.x2, beam.y2)
				.stroke({ width: 2.2, color: 0xffffff, alpha: beam.lifeRatio });
		}

		for (let i = 0; i < snap.enemies.length; i++) {
			const e = snap.enemies[i];
			if (!e.active) continue;
			entities += 1;
			const ex = e.prevX + (e.x - e.prevX) * alpha;
			const ey = e.prevY + (e.y - e.prevY) * alpha;
			drawEnemyActor(g, e, ex, ey, p);
		}

		for (let i = 0; i < snap.projectiles.length; i++) {
			const pr = snap.projectiles[i];
			if (!pr.active) continue;
			entities += 1;
			const bx = pr.prevX + (pr.x - pr.prevX) * alpha;
			const by = pr.prevY + (pr.y - pr.prevY) * alpha;
			drawProjectileBolt(g, pr, bx, by);
		}

		this.sparks.stepAndDraw(dt, (sx, sy, svx, svy, life, col) => {
			g.moveTo(sx, sy)
				.lineTo(sx - svx * 0.025, sy - svy * 0.025)
				.stroke({ width: 2.2 * life + 0.8, color: col, alpha: life });
		});

		const flashRatio = this.muzzleFlashMax > 0 ? this.muzzleFlashTime / this.muzzleFlashMax : 0;
		drawPlayerActor(g, snap.player, px, py, p, flashRatio);
		if (snap.summary.phase === 'playing' || snap.summary.phase === 'wave-clear') {
			drawDynamicReticle(g, snap.player, p);
		}
		this.activeEntityCount = entities;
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
		this.destroyed = true;
		this.detachContextListeners?.();
		this.detachContextListeners = null;
		Ticker.system.autoStart = false;
		Ticker.system.stop();
		Ticker.shared.autoStart = false;
		Ticker.shared.stop();
		if (this.initialized) {
			this.initialized = false;
			this.app.destroy(
				{ removeView: true },
				{ children: true, texture: true, textureSource: true, context: true }
			);
		}
	}
}
