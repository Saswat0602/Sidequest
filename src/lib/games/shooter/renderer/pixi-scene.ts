import 'pixi.js/unsafe-eval';
import { Application, Graphics, Ticker } from 'pixi.js';
import { SHOOTER_WALL_THICKNESS } from '#lib/games/shooter/game/arenas.js';
import type { ShooterArenaDef, ShooterSnapshot } from '#lib/games/shooter/game/types.js';
import { BARREL_RADIUS, ENEMY_SPECS, PLAYER_RADIUS } from '#lib/games/shooter/game/weapons.js';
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
	private shakeTime = 0;
	private shakeMag = 0;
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
		this.updateCamera(px, py, arena, dt, shakeAllowed);

		const g = this.dynamicLayer;
		const p = this.palette;
		g.clear();
		let entities = 1;

		for (let i = 0; i < snap.pickups.length; i++) {
			const pk = snap.pickups[i];
			if (!pk.active) continue;
			entities += 1;
			const color = pk.kind === 'medkit' ? p.medkitFill : p.ammoFill;
			const pulse = 1 + Math.sin(pk.pulsePhase) * 0.12;
			g.circle(pk.x, pk.y, 13 * pulse).fill({ color, alpha: 0.25 });
			g.roundRect(pk.x - 9, pk.y - 9, 18, 18, 4)
				.fill({ color })
				.stroke({ width: 2, color: p.playerStroke });
		}

		for (let i = 0; i < snap.barrels.length; i++) {
			const b = snap.barrels[i];
			if (!b.active) continue;
			entities += 1;
			g.circle(b.x, b.y, BARREL_RADIUS)
				.fill({ color: b.fuseFlash > 0 ? 0xf5c948 : p.barrelFill })
				.stroke({ width: 2.5, color: p.playerStroke });
			g.rect(b.x - 9, b.y - 3, 18, 6).fill({ color: p.barrelStripe, alpha: 0.9 });
		}

		for (let i = 0; i < snap.explosions.length; i++) {
			const exp = snap.explosions[i];
			if (!exp.active) continue;
			const progress = 1 - exp.lifeRatio;
			g.circle(exp.x, exp.y, 24 + progress * exp.maxRadius)
				.fill({ color: 0xdb8c5a, alpha: exp.lifeRatio * 0.16 })
				.stroke({ width: 4, color: 0xe05a55, alpha: exp.lifeRatio * 0.9 });
		}

		for (let i = 0; i < snap.beams.length; i++) {
			const beam = snap.beams[i];
			if (!beam.active) continue;
			g.moveTo(beam.x1, beam.y1)
				.lineTo(beam.x2, beam.y2)
				.stroke({ width: 6 * beam.lifeRatio, color: beam.colorHex, alpha: beam.lifeRatio * 0.95 });
			g.moveTo(beam.x1, beam.y1)
				.lineTo(beam.x2, beam.y2)
				.stroke({ width: 2, color: 0xffffff, alpha: beam.lifeRatio });
		}

		for (let i = 0; i < snap.enemies.length; i++) {
			const e = snap.enemies[i];
			if (!e.active) continue;
			entities += 1;
			const ex = e.prevX + (e.x - e.prevX) * alpha;
			const ey = e.prevY + (e.y - e.prevY) * alpha;
			const fill = e.hitFlash > 0.25 ? 0xf4f4f1 : ENEMY_SPECS[e.kind].colorHex;
			if (e.telegraphRatio > 0) {
				g.moveTo(ex, ey)
					.lineTo(ex + Math.cos(e.aimAngle) * 140, ey + Math.sin(e.aimAngle) * 140)
					.stroke({ width: 1.5, color: 0xe05a55, alpha: e.telegraphRatio * 0.7 });
			}
			g.circle(ex, ey, e.radius)
				.fill({ color: fill })
				.stroke({ width: 2.2, color: p.playerStroke });
			g.moveTo(ex, ey)
				.lineTo(
					ex + Math.cos(e.aimAngle) * (e.radius + 6),
					ey + Math.sin(e.aimAngle) * (e.radius + 6)
				)
				.stroke({ width: 3.5, color: p.playerStroke });
			if (e.hpRatio < 1) {
				const bw = e.radius * 2;
				g.rect(ex - e.radius, ey - e.radius - 9, bw, 4).fill({ color: p.enemyHpTrack });
				g.rect(ex - e.radius, ey - e.radius - 9, bw * e.hpRatio, 4).fill({ color: 0xe05a55 });
			}
		}

		for (let i = 0; i < snap.projectiles.length; i++) {
			const pr = snap.projectiles[i];
			if (!pr.active) continue;
			entities += 1;
			const bx = pr.prevX + (pr.x - pr.prevX) * alpha;
			const by = pr.prevY + (pr.y - pr.prevY) * alpha;
			g.circle(bx, by, pr.radius).fill({ color: pr.colorHex });
		}

		this.sparks.stepAndDraw(dt, (sx, sy, life, col) => {
			g.circle(sx, sy, 2.8 * life + 1).fill({ color: col, alpha: life });
		});

		this.drawPlayerAndReticle(g, snap, px, py);
		this.activeEntityCount = entities;
		this.app.render();
	}

	private drawPlayerAndReticle(g: Graphics, snap: ShooterSnapshot, px: number, py: number): void {
		const p = this.palette;
		if (snap.player.invulnerable) {
			g.circle(px, py, PLAYER_RADIUS + 6).stroke({ width: 2, color: 0x94adc2, alpha: 0.75 });
		}
		g.circle(px, py, PLAYER_RADIUS)
			.fill({ color: snap.player.hurtFlash > 0.25 ? 0xe05a55 : p.playerFill })
			.stroke({ width: 2.8, color: p.playerStroke });
		g.moveTo(px, py)
			.lineTo(
				px + Math.cos(snap.player.aimAngle) * (PLAYER_RADIUS + 11),
				py + Math.sin(snap.player.aimAngle) * (PLAYER_RADIUS + 11)
			)
			.stroke({ width: 4.5, color: p.playerStroke });

		if (snap.player.reloading) {
			const endAngle = -Math.PI / 2 + Math.PI * 2 * snap.player.reloadProgress;
			g.arc(px, py, PLAYER_RADIUS + 8, -Math.PI / 2, endAngle).stroke({
				width: 2.5,
				color: 0xdb8c5a
			});
		}

		if (snap.summary.phase === 'playing' || snap.summary.phase === 'wave-clear') {
			const ax = snap.player.aimX;
			const ay = snap.player.aimY;
			g.circle(ax, ay, 9).stroke({ width: 1.6, color: p.reticle, alpha: 0.85 });
			g.moveTo(ax - 14, ay)
				.lineTo(ax - 6, ay)
				.stroke({ width: 1.6, color: p.reticle });
			g.moveTo(ax + 6, ay)
				.lineTo(ax + 14, ay)
				.stroke({ width: 1.6, color: p.reticle });
			g.moveTo(ax, ay - 14)
				.lineTo(ax, ay - 6)
				.stroke({ width: 1.6, color: p.reticle });
			g.moveTo(ax, ay + 6)
				.lineTo(ax, ay + 14)
				.stroke({ width: 1.6, color: p.reticle });
		}
	}

	private updateCamera(
		px: number,
		py: number,
		arena: ShooterArenaDef,
		dt: number,
		shakeAllowed: boolean
	): void {
		const fitScale = Math.min((this.width - 24) / arena.width, (this.height - 24) / arena.height);
		const mobileFollowScale = Math.max(fitScale, Math.min(0.82, this.width / 640));
		this.camScale = this.width < 768 ? mobileFollowScale : Math.max(0.45, fitScale);

		const viewW = this.width / this.camScale;
		const viewH = this.height / this.camScale;
		let targetX = viewW >= arena.width ? (arena.width - viewW) * 0.5 : px - viewW * 0.5;
		let targetY = viewH >= arena.height ? (arena.height - viewH) * 0.5 : py - viewH * 0.5;
		if (viewW < arena.width) targetX = Math.max(0, Math.min(arena.width - viewW, targetX));
		if (viewH < arena.height) targetY = Math.max(0, Math.min(arena.height - viewH, targetY));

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

		this.camX = targetX + sx;
		this.camY = targetY + sy;
		this.app.stage.scale.set(this.camScale, this.camScale);
		this.app.stage.position.set(-this.camX * this.camScale, -this.camY * this.camScale);
	}

	private redrawStaticArena(): void {
		const arena = this.arena;
		if (!arena) return;
		const g = this.staticLayer;
		const p = this.palette;
		g.clear();

		g.rect(0, 0, arena.width, arena.height)
			.fill({ color: p.floor })
			.stroke({ width: SHOOTER_WALL_THICKNESS, color: p.wallStroke, alignment: 1 });

		for (let x = 80; x < arena.width; x += 80) g.moveTo(x, 0).lineTo(x, arena.height);
		for (let y = 80; y < arena.height; y += 80) g.moveTo(0, y).lineTo(arena.width, y);
		g.stroke({ width: 1, color: p.grid, alpha: 0.7 });

		for (const gate of arena.enemySpawns) {
			g.circle(gate.x, gate.y, 18).stroke({ width: 2, color: p.spawnGate, alpha: 0.4 });
		}

		for (const cover of arena.covers) {
			g.roundRect(cover.x, cover.y, cover.w, cover.h, 5)
				.fill({ color: p.wallFill })
				.stroke({ width: 2, color: p.wallStroke });
		}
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
