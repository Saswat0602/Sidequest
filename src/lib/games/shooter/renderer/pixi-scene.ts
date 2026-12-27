import type { ShooterStepEvents, PlayerSnapshot } from '../game/types.js';
import { WEAPON_SPECS } from '../game/weapons.js';
import { mapArenaAim } from './arena-aim.js';
import { Graphics } from 'pixi.js';
import type { ShooterArenaDef, ShooterSnapshot } from '#lib/games/shooter/game/types.js';
import { ShooterActorSprites } from '#lib/games/shooter/renderer/pixi-actors.js';
import { drawArenaStatic } from '#lib/games/shooter/renderer/pixi-arena.js';
import { ShooterDecalPool } from '#lib/games/shooter/renderer/pixi-decals.js';
import {
	DAY_SHOOTER_PALETTE,
	NIGHT_SHOOTER_PALETTE,
	type ShooterPalette
} from '#lib/games/shooter/renderer/pixi-palette.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import { PixiHost } from '#lib/platform/engine/pixi-host.js';
import {
	observeWebGLContext,
	type WebGLContextCallbacks
} from '#lib/platform/engine/webgl-context.js';

export class ShooterPixiScene {
	private readonly pixi = new PixiHost(() => {
		this.decals.refreshAtlas(null);
		this.actors.destroyTextures();
	});
	private readonly app = this.pixi.app;
	private readonly staticLayer = new Graphics();
	private readonly decals = new ShooterDecalPool();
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
	private recoilOffset = 0;
	private initialized = false;
	private webglContext: ReturnType<typeof observeWebGLContext> | null = null;

	constructor() {
		this.app.stage.addChild(this.staticLayer, this.decals.root, this.actors.root);
	}

	async init(
		host: HTMLElement,
		isNight: boolean,
		callbacks: WebGLContextCallbacks = {}
	): Promise<void> {
		this.palette = isNight ? NIGHT_SHOOTER_PALETTE : DAY_SHOOTER_PALETTE;
		this.width = Math.max(320, host.clientWidth || 1280);
		this.height = Math.max(240, host.clientHeight || 720);

		const resolution = getCappedDevicePixelRatio();
		const ready = await this.pixi.init({
			width: this.width,
			height: this.height,
			backgroundColor: this.palette.background,
			antialias: resolution < 1.5,
			preference: ['webgl', 'canvas'],
			resolution,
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
				this.decals.refreshAtlas(this.actors.getAtlas());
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
		if (!this.isContextLost()) {
			this.actors.refreshTextures(this.app.renderer, this.palette);
			this.decals.refreshAtlas(this.actors.getAtlas());
		}
		if (this.arena) this.redrawStaticArena();
	}

	setArena(arena: ShooterArenaDef): void {
		this.arena = arena;
		this.camInitialized = false;
		this.muzzleFlashTime = 0;
		this.actors.sparks.clear();
		this.actors.effects.clear();
		this.decals.clear();
		if (this.initialized) this.redrawStaticArena();
	}

	resize(width: number, height: number): void {
		this.width = Math.max(320, Math.round(width));
		this.height = Math.max(240, Math.round(height));
		if (this.initialized && !this.isContextLost()) {
			this.app.renderer.resize(this.width, this.height, getCappedDevicePixelRatio());
		}
	}

	triggerShake(mag: number, durationSec = 0.14): void {
		this.shakeMag = Math.max(this.shakeMag, mag);
		this.shakeTime = Math.max(this.shakeTime, durationSec);
	}

	triggerMuzzleFlash(durationSec = 0.065, recoilPx = 4): void {
		this.muzzleFlashMax = durationSec;
		this.muzzleFlashTime = durationSec;
		this.recoilOffset = Math.max(this.recoilOffset, recoilPx);
	}

	emitCombat(events: ShooterStepEvents, player: PlayerSnapshot): void {
		this.actors.effects.emit(events, player);
		const atlas = this.actors.getAtlas();
		if (events.firedWeapon && !WEAPON_SPECS[events.firedWeapon].hitscan && atlas) {
			const perp = player.aimAngle + Math.PI * 0.5;
			const ejectX = player.x + Math.cos(perp) * (10 + Math.random() * 8);
			const ejectY = player.y + Math.sin(perp) * (10 + Math.random() * 8);
			this.decals.stampCasing(atlas, ejectX, ejectY, player.aimAngle + (Math.random() - 0.5) * 1.6);
		}
		if (events.barrelExploded && atlas && events.barrelKind === 'fuel') {
			this.decals.stampScorch(atlas, events.barrelX, events.barrelY, 1.85);
		}
		if (events.grenadeExploded && atlas) {
			this.decals.stampScorch(atlas, events.grenadeX, events.grenadeY, 1.75);
		}
		if (events.bossDefeated && atlas) {
			this.decals.stampScorch(atlas, events.bossX, events.bossY, 2.4);
			this.actors.sparks.emitBurst(events.bossX, events.bossY, 32, 340, 0xf5c948);
		}
		for (let i = 0; i < events.killBurstCount; i++) {
			const kill = events.killBursts[i];
			const heavy = kill.kind === 'bruiser' || kill.kind === 'bomber' || kill.kind === 'juggernaut';
			const sparkCount = kill.kind === 'juggernaut' ? 24 : heavy ? 16 : 9;
			this.actors.sparks.emitDirectionalBurst(
				kill.x,
				kill.y,
				kill.dirX,
				kill.dirY,
				sparkCount,
				heavy ? 280 : 210,
				kill.colorHex
			);
			if (!atlas) continue;
			if (kill.kind === 'bomber' || kill.kind === 'juggernaut') {
				this.decals.stampScorch(atlas, kill.x, kill.y, kill.kind === 'juggernaut' ? 2.1 : 1.4);
			}
			const angle = Math.atan2(kill.dirY, kill.dirX);
			this.decals.stampSplatter(atlas, kill.x, kill.y, angle, kill.colorHex, heavy ? 1.35 : 0.95);
		}
	}
	stampScorch(x: number, y: number, scale = 1.6): void {
		const atlas = this.actors.getAtlas();
		if (atlas) this.decals.stampScorch(atlas, x, y, scale);
	}
	emitSparks(x: number, y: number, count: number, speed: number, colorHex: number): void {
		this.actors.sparks.emitBurst(x, y, count, speed, colorHex);
	}

	screenToWorld(clientX: number, clientY: number, out: { x: number; y: number }): void {
		if (!this.initialized) return;
		const rect = this.app.canvas.getBoundingClientRect();
		mapArenaAim(clientX, clientY, rect, this.app.screen, this.app.stage, out);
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
		if (this.recoilOffset > 0) this.recoilOffset = Math.max(0, this.recoilOffset - dt * 52);

		const flashRatio = this.muzzleFlashMax > 0 ? this.muzzleFlashTime / this.muzzleFlashMax : 0;
		this.actors.update(snap, alpha, dt, px, py, this.palette, flashRatio, this.recoilOffset);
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

	destroy(): void {
		this.initialized = false;
		this.webglContext?.dispose();
		this.webglContext = null;
		this.pixi.dispose();
	}
}
