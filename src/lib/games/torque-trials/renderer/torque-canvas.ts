import { TORQUE_WORLD_H } from '#lib/games/torque-trials/game/constants.js';
import type { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';
import {
	getBiomePalette,
	type BiomePalette
} from '#lib/games/torque-trials/renderer/torque-biomes.js';
import {
	drawGhostRig,
	drawPlayerRig
} from '#lib/games/torque-trials/renderer/torque-vehicle-draw.js';
import {
	drawBestAndFinishFlags,
	drawBiomeScenery,
	drawCaveCeiling,
	drawDistanceSigns,
	drawWorldBridges,
	drawWorldPickups,
	drawWorldProps,
	drawWorldSeesaws,
	drawWorldTerrain
} from '#lib/games/torque-trials/renderer/torque-world-draw.js';

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

export class TorqueCanvasRenderer {
	public readonly canvas: HTMLCanvasElement;
	private readonly ctx: CanvasRenderingContext2D;
	private readonly sprites: BakedTorqueSprites;
	private readonly host: HTMLElement;
	private cssW = 960;
	private cssH = 600;
	private dpr = 1;
	private night = true;
	private reducedMotion = false;
	private showGhost = false;
	private camX = 0;
	private camY = 300;
	private camZoom = 0.96;
	private shakeMag = 0;
	private shakeTimer = 0;
	private shakeTotal = 0.01;
	private animTime = 0;
	private cachedGrad: CanvasGradient | null = null;
	private cachedGradKey = '';

	constructor(host: HTMLElement, sprites: BakedTorqueSprites) {
		this.host = host;
		this.sprites = sprites;
		this.canvas = document.createElement('canvas');
		this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
		const ctx = this.canvas.getContext('2d');
		if (!ctx) throw new Error('Canvas 2D context unavailable');
		this.ctx = ctx;
		host.appendChild(this.canvas);
		this.refreshBounds();
	}

	public setNight(night: boolean): void {
		this.night = night;
		this.cachedGradKey = '';
	}

	public setReducedMotion(enabled: boolean): void {
		this.reducedMotion = enabled;
	}

	public setShowGhost(enabled: boolean): void {
		this.showGhost = enabled;
	}

	public resetCamera(sim: TorqueTrialsSimulation): void {
		const c = sim.chassis;
		this.camX = c.x + clamp(c.vx * 0.45, -80, 320);
		this.camY = c.y - 60;
		this.camZoom = 0.96;
		this.shakeMag = 0;
		this.shakeTimer = 0;
	}

	public triggerShake(mag: number, duration: number): void {
		if (this.reducedMotion || mag <= 0 || duration <= 0) return;
		if (mag >= this.shakeMag || this.shakeTimer <= 0) {
			this.shakeMag = mag;
			this.shakeTimer = duration;
			this.shakeTotal = duration;
		}
	}

	public refreshBounds(): void {
		const rect = this.host.getBoundingClientRect();
		this.cssW = Math.max(320, Math.round(rect.width || window.innerWidth || 960));
		this.cssH = Math.max(280, Math.round(rect.height || window.innerHeight || 600));
		this.dpr = getCappedDevicePixelRatio();
		this.canvas.width = Math.round(this.cssW * this.dpr);
		this.canvas.height = Math.round(this.cssH * this.dpr);
		this.cachedGradKey = '';
	}

	public render(
		sim: TorqueTrialsSimulation,
		dt: number,
		gasActive: boolean,
		shakeEnabled: boolean,
		alpha = 1
	): void {
		this.animTime += dt;
		const t = clamp(alpha, 0, 1);
		const ctx = this.ctx;
		const c = sim.chassis;
		const rx = c.prevX + (c.x - c.prevX) * t;
		const ry = c.prevY + (c.y - c.prevY) * t;
		const rAngle =
			c.prevAngle +
			Math.atan2(Math.sin(c.angle - c.prevAngle), Math.cos(c.angle - c.prevAngle)) * t;
		const rearWX = c.rear.prevWorldX + (c.rear.worldX - c.rear.prevWorldX) * t;
		const rearWY = c.rear.prevWorldY + (c.rear.worldY - c.rear.prevWorldY) * t;
		const rearRot = c.rear.prevRot + (c.rear.rot - c.rear.prevRot) * t;
		const frontWX = c.front.prevWorldX + (c.front.worldX - c.front.prevWorldX) * t;
		const frontWY = c.front.prevWorldY + (c.front.worldY - c.front.prevWorldY) * t;
		const frontRot = c.front.prevRot + (c.front.rot - c.front.prevRot) * t;

		const isPortrait = this.cssW < 640 && this.cssH > this.cssW;
		const fitScale = Math.min(this.cssH / TORQUE_WORLD_H, this.cssW / (isPortrait ? 580 : 880));
		const baseScale = fitScale * this.camZoom;
		const anchorFracX = isPortrait ? 0.3 : 0.32;
		const anchorFracY = isPortrait ? 0.54 : 0.54;
		// Keep player rig strictly inside visible screen even at 140+ km/h Turbo speed on portrait phones
		const maxLookAhead = Math.max(40, (this.cssW * anchorFracX) / Math.max(0.25, baseScale) - 108);
		const lookAhead = clamp(c.vx * (isPortrait ? 0.24 : 0.38), -80, maxLookAhead);
		const speedFactor = clamp(Math.abs(c.vx) / 960, 0, 1);
		const airFactor = clamp(c.airtime / 1.15, 0, 1);
		const targetZoom = clamp(1.0 - Math.max(speedFactor * 0.28, airFactor * 0.36), 0.64, 1.0);
		this.camX += (rx + lookAhead - this.camX) * (1 - Math.exp(-9.5 * dt));
		this.camY += (ry - 60 + clamp(c.vy * 0.14, -95, 70) - this.camY) * (1 - Math.exp(-6.8 * dt));
		this.camZoom += (targetZoom - this.camZoom) * (1 - Math.exp(-4.2 * dt));

		let sx = 0;
		let sy = 0;
		if (this.shakeTimer > 0) {
			this.shakeTimer = Math.max(0, this.shakeTimer - dt);
			if (shakeEnabled && !this.reducedMotion) {
				const falloff = this.shakeTimer / Math.max(0.01, this.shakeTotal);
				sx = Math.sin(this.animTime * 95) * this.shakeMag * falloff;
				sy = Math.cos(this.animTime * 119) * this.shakeMag * falloff;
			}
		}

		const palette = getBiomePalette(sim.activeBiome, this.night);
		const viewLeft = this.camX - (this.cssW * (anchorFracX + 0.14)) / baseScale - 240;
		const viewRight = this.camX + (this.cssW * (1 - anchorFracX + 0.14)) / baseScale + 240;

		ctx.save();
		ctx.scale(this.dpr, this.dpr);
		ctx.clearRect(0, 0, this.cssW, this.cssH);
		this.drawSkyAndParallax(ctx, sim.activeBiome, palette);

		ctx.save();
		ctx.translate(this.cssW * anchorFracX + sx, this.cssH * anchorFracY + sy);
		ctx.scale(baseScale, baseScale);
		ctx.translate(-this.camX, -this.camY);

		drawWorldTerrain(ctx, sim, palette, viewLeft, viewRight);
		drawCaveCeiling(ctx, this.sprites, sim, palette, viewLeft, viewRight);
		drawBiomeScenery(ctx, this.sprites, sim, viewLeft, viewRight);
		drawDistanceSigns(ctx, this.sprites, sim, palette, this.night, viewLeft, viewRight);
		drawWorldProps(ctx, this.sprites, sim, viewLeft, viewRight);
		drawWorldBridges(ctx, this.sprites, sim, this.animTime, viewLeft, viewRight);
		drawWorldSeesaws(ctx, this.sprites, sim, viewLeft, viewRight);
		drawWorldPickups(
			ctx,
			this.sprites,
			sim,
			this.animTime,
			this.reducedMotion,
			viewLeft,
			viewRight
		);
		drawBestAndFinishFlags(ctx, this.sprites, sim, viewLeft, viewRight);
		drawGhostRig(ctx, this.sprites, sim, rx, ry, this.showGhost);
		drawPlayerRig(ctx, this.sprites, sim, {
			gasActive,
			rx,
			ry,
			rAngle,
			rearWX,
			rearWY,
			rearRot,
			frontWX,
			frontWY,
			frontRot,
			animTime: this.animTime,
			reducedMotion: this.reducedMotion,
			showGhost: this.showGhost
		});
		this.drawParticles(ctx, sim);
		this.drawPopups(ctx, sim);
		ctx.restore();

		this.drawScreenOverlays(ctx, sim, speedFactor);
		ctx.restore();
	}

	private drawSkyAndParallax(
		ctx: CanvasRenderingContext2D,
		biome: string,
		pal: BiomePalette
	): void {
		const gradKey = `${biome}:${this.night ? 1 : 0}:${this.cssH}`;
		if (!this.cachedGrad || this.cachedGradKey !== gradKey) {
			const grad = ctx.createLinearGradient(0, 0, 0, this.cssH);
			grad.addColorStop(0, pal.skyTop);
			grad.addColorStop(1, pal.skyBot);
			this.cachedGrad = grad;
			this.cachedGradKey = gradKey;
		}
		ctx.fillStyle = this.cachedGrad;
		ctx.fillRect(0, 0, this.cssW, this.cssH);

		if (pal.hasStars) {
			ctx.fillStyle = 'rgba(244,244,238,0.5)';
			for (let i = 0; i < 24; i += 1) {
				const sx = (i * 197 + 41) % this.cssW;
				const sy = (i * 89 + 23) % (this.cssH * 0.42);
				ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.5, i % 4 === 0 ? 2 : 1.5);
			}
		}
		const celestialR = this.cssW < 640 ? 20 : 28;
		ctx.beginPath();
		ctx.arc(this.cssW * 0.84, this.cssH * 0.24, celestialR, 0, Math.PI * 2);
		ctx.fillStyle = pal.celestialColor;
		ctx.globalAlpha = 0.82;
		ctx.fill();
		ctx.globalAlpha = 1;

		ctx.fillStyle = pal.ridgeFar;
		ctx.beginPath();
		ctx.moveTo(0, this.cssH);
		for (let x = 0; x <= this.cssW + 48; x += 48) {
			const wx = x + this.camX * 0.16;
			ctx.lineTo(x, this.cssH * 0.56 + Math.sin(wx * 0.004) * 62 + Math.cos(wx * 0.011) * 20);
		}
		ctx.lineTo(this.cssW, this.cssH);
		ctx.closePath();
		ctx.fill();

		ctx.fillStyle = pal.ridgeMid;
		ctx.beginPath();
		ctx.moveTo(0, this.cssH);
		for (let x = 0; x <= this.cssW + 36; x += 36) {
			const wx = x + this.camX * 0.36;
			ctx.lineTo(x, this.cssH * 0.71 + Math.sin(wx * 0.0068 + 1.4) * 44);
		}
		ctx.lineTo(this.cssW, this.cssH);
		ctx.closePath();
		ctx.fill();
	}

	private drawParticles(ctx: CanvasRenderingContext2D, sim: TorqueTrialsSimulation): void {
		for (let i = 0; i < sim.particles.length; i += 1) {
			const p = sim.particles[i];
			if (!p.active) continue;
			const ratio = p.life / Math.max(0.01, p.maxLife);
			ctx.globalAlpha = ratio;
			if (p.kind === 'mud' || p.kind === 'snow') {
				ctx.fillStyle = p.kind === 'mud' ? '#5c3f2e' : '#e8f1f8';
				ctx.beginPath();
				ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
				ctx.fill();
			} else {
				const key: TorqueSpriteKey =
					p.kind === 'ring'
						? 'fx_explosion'
						: p.kind === 'spark'
							? 'fx_spark_burst'
							: p.kind === 'flame'
								? 'fx_thruster_flame'
								: 'fx_dust_cloud';
				const sz = p.kind === 'ring' ? p.size * (2.6 - ratio * 1.4) : p.size * 1.65;
				ctx.globalAlpha = p.kind === 'dust' ? ratio * 0.48 : ratio * 0.88;
				ctx.drawImage(this.sprites.bitmaps[key], p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
			}
		}
		ctx.globalAlpha = 1;
	}

	private drawPopups(ctx: CanvasRenderingContext2D, sim: TorqueTrialsSimulation): void {
		ctx.font = '800 18px system-ui, -apple-system, sans-serif';
		ctx.textAlign = 'center';
		for (let i = 0; i < sim.popups.length; i += 1) {
			const pop = sim.popups[i];
			if (!pop.active) continue;
			ctx.globalAlpha = pop.life / Math.max(0.01, pop.maxLife);
			ctx.fillStyle = pop.color;
			ctx.fillText(pop.text, pop.x, pop.y);
		}
		ctx.globalAlpha = 1;
	}

	private drawScreenOverlays(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		speedFactor: number
	): void {
		if (
			!this.reducedMotion &&
			sim.phase === 'playing' &&
			(speedFactor > 0.78 || sim.powerups.turbo > 0)
		) {
			ctx.strokeStyle = 'rgba(244,244,238,0.08)';
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			for (let i = 0; i < 5; i += 1) {
				const lx = this.cssW * 1.4 - ((this.animTime * 980 + i * 260) % (this.cssW * 1.4));
				const ly = 74 + i * ((this.cssH - 180) / 4);
				ctx.moveTo(lx, ly);
				ctx.lineTo(lx + 42, ly);
			}
			ctx.stroke();
		}
		if (sim.phase === 'playing' && sim.pickups.length > 0 && sim.fuel <= 25) {
			const alpha = this.reducedMotion ? 0.16 : 0.14 + Math.abs(Math.sin(this.animTime * 7)) * 0.2;
			ctx.strokeStyle = `rgba(185,43,39,${alpha.toFixed(3)})`;
			ctx.lineWidth = 14;
			ctx.strokeRect(7, 7, this.cssW - 14, this.cssH - 14);
		}
		// SVG stunt banners cleanly positioned in top-center band (zero play-lane clutter)
		if (sim.activeBanner && sim.activeBannerTimer > 0 && sim.phase === 'playing') {
			const bKey: TorqueSpriteKey =
				sim.activeBanner === 'neckflip'
					? 'fx_banner_neckflip'
					: sim.activeBanner === 'flip'
						? 'fx_banner_flip'
						: sim.activeBanner === 'perfect'
							? 'fx_banner_perfect'
							: 'fx_banner_airtime';
			const alpha = Math.min(1, sim.activeBannerTimer * 2.4);
			ctx.save();
			ctx.globalAlpha = alpha;
			const bw = Math.min(260, this.cssW * 0.56);
			const bh = bw * 0.26;
			ctx.drawImage(this.sprites.bitmaps[bKey], (this.cssW - bw) * 0.5, 58, bw, bh);
			ctx.restore();
		} else if (sim.phase === 'game_over_transition') {
			const aKey: TorqueSpriteKey =
				sim.pendingEndPhase === 'out_of_fuel' ? 'fx_alert_lowfuel' : 'fx_alert_driverdown';
			ctx.save();
			ctx.globalAlpha = 0.94;
			const bw = Math.min(300, this.cssW * 0.65);
			const bh = bw * 0.28;
			ctx.drawImage(this.sprites.bitmaps[aKey], (this.cssW - bw) * 0.5, this.cssH * 0.22, bw, bh);
			ctx.restore();
		}
	}

	public dispose(): void {
		this.canvas.width = 0;
		this.canvas.height = 0;
		this.canvas.remove();
	}
}
