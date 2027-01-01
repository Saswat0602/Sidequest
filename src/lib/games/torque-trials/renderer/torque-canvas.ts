import {
	TORQUE_PIXELS_PER_METER,
	TORQUE_WORLD_H
} from '#lib/games/torque-trials/game/constants.js';
import type { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { getTerrainFloorY } from '#lib/games/torque-trials/game/terrain.js';
import type { TorquePickupKind } from '#lib/games/torque-trials/game/types.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';
import {
	getBiomePalette,
	type BiomePalette
} from '#lib/games/torque-trials/renderer/torque-biomes.js';

function clamp(v: number, min: number, max: number): number {
	return v < min ? min : v > max ? max : v;
}

function pickupSpriteKey(kind: TorquePickupKind): TorqueSpriteKey {
	if (kind === 'coin_5') return 'pickup_coin_bronze';
	if (kind === 'coin_25') return 'pickup_coin_silver';
	if (kind === 'coin_100') return 'pickup_coin_gold';
	if (kind === 'coin_500') return 'pickup_coin_gem';
	if (kind === 'fuel_can') return 'pickup_fuel_can';
	if (kind === 'turbo') return 'powerup_turbo';
	if (kind === 'magnet') return 'powerup_magnet';
	if (kind === 'shield') return 'powerup_shield';
	return 'powerup_eco_fuel';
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

		const lookAhead = clamp(c.vx * 0.46, -110, 340);
		const targetX = rx + lookAhead;
		const targetY = ry - 60 + clamp(c.vy * 0.14, -95, 70);
		const speedFactor = clamp(Math.abs(c.vx) / 960, 0, 1);
		const airFactor = clamp(c.airtime / 1.15, 0, 1);
		const targetZoom = clamp(1.0 - Math.max(speedFactor * 0.3, airFactor * 0.38), 0.62, 1.0);

		this.camX += (targetX - this.camX) * (1 - Math.exp(-9.5 * dt));
		this.camY += (targetY - this.camY) * (1 - Math.exp(-6.8 * dt));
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
		const baseScale = (this.cssH / TORQUE_WORLD_H) * this.camZoom;
		const viewLeft = this.camX - (this.cssW * 0.42) / baseScale - 240;
		const viewRight = this.camX + (this.cssW * 0.78) / baseScale + 240;

		ctx.save();
		ctx.scale(this.dpr, this.dpr);
		ctx.clearRect(0, 0, this.cssW, this.cssH);
		this.drawSkyAndParallax(ctx, sim.activeBiome, palette);

		ctx.save();
		ctx.translate(this.cssW * 0.34 + sx, this.cssH * 0.54 + sy);
		ctx.scale(baseScale, baseScale);
		ctx.translate(-this.camX, -this.camY);

		this.drawTerrain(ctx, sim, palette, viewLeft, viewRight);
		this.drawDistanceSigns(ctx, sim, palette, viewLeft, viewRight);
		this.drawProps(ctx, sim, viewLeft, viewRight);
		this.drawBridges(ctx, sim, viewLeft, viewRight);
		this.drawSeesaws(ctx, sim, viewLeft, viewRight);
		this.drawPickups(ctx, sim, viewLeft, viewRight);
		this.drawBestAndFinishFlags(ctx, sim, viewLeft, viewRight);
		this.drawGhost(ctx, sim, rx, ry);
		this.drawVehicle(
			ctx,
			sim,
			gasActive,
			rx,
			ry,
			rAngle,
			rearWX,
			rearWY,
			rearRot,
			frontWX,
			frontWY,
			frontRot
		);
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

		// Sun / Moon / Earth disc
		ctx.beginPath();
		ctx.arc(this.cssW * 0.82, this.cssH * 0.2, 28, 0, Math.PI * 2);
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

	private drawTerrain(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		pal: BiomePalette,
		viewLeft: number,
		viewRight: number
	): void {
		const pts = sim.activeTerrain;
		if (pts.length < 2) return;
		ctx.beginPath();
		let started = false;
		let lastX = pts[pts.length - 1].x;
		for (let i = 0; i < pts.length; i += 1) {
			const p = pts[i];
			const nextX = i + 1 < pts.length ? pts[i + 1].x : p.x + 900;
			const prevX = i > 0 ? pts[i - 1].x : p.x - 900;
			if (nextX < viewLeft || prevX > viewRight) continue;
			if (!started) {
				ctx.moveTo(p.x - 400, 1200);
				ctx.lineTo(p.x - 400, p.y);
				started = true;
			}
			ctx.lineTo(p.x, p.y);
			lastX = p.x;
		}
		if (!started) return;
		const lastPt = pts[pts.length - 1];
		if (lastX >= lastPt.x) ctx.lineTo(lastX + 900, lastPt.y);
		ctx.lineTo(lastX + 900, 1200);
		ctx.closePath();
		ctx.fillStyle = pal.groundFill;
		ctx.fill();

		ctx.beginPath();
		started = false;
		for (let i = 0; i < pts.length; i += 1) {
			const p = pts[i];
			const nextX = i + 1 < pts.length ? pts[i + 1].x : p.x + 900;
			const prevX = i > 0 ? pts[i - 1].x : p.x - 900;
			if (nextX < viewLeft || prevX > viewRight) continue;
			if (!started) {
				ctx.moveTo(p.x - (i === 0 ? 400 : 0), p.y);
				started = true;
			} else {
				ctx.lineTo(p.x, p.y);
			}
		}
		if (lastX >= lastPt.x) ctx.lineTo(lastX + 900, lastPt.y);
		// Solid dark soil lip underneath, crisp turf/sand/snow cap on top (no center split line)
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		ctx.strokeStyle = pal.groundDeep;
		ctx.lineWidth = 14;
		ctx.stroke();
		ctx.strokeStyle = pal.topBand;
		ctx.lineWidth = 9;
		ctx.stroke();
	}

	private drawDistanceSigns(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		pal: BiomePalette,
		viewLeft: number,
		viewRight: number
	): void {
		const stepPx = 100 * TORQUE_PIXELS_PER_METER;
		const firstIdx = Math.max(1, Math.floor((viewLeft - sim.stage.spawn[0]) / stepPx));
		const lastIdx = Math.ceil((viewRight - sim.stage.spawn[0]) / stepPx);
		ctx.font = '800 13px system-ui, sans-serif';
		ctx.textAlign = 'center';
		for (let idx = firstIdx; idx <= lastIdx; idx += 1) {
			const x = sim.stage.spawn[0] + idx * stepPx;
			if (sim.mode === 'campaign' && x >= sim.stage.finishX - 100) continue;
			const y = getTerrainFloorY(sim.activeTerrain, x);
			ctx.fillStyle = pal.groundDeep;
			ctx.fillRect(x - 2, y - 48, 4, 48);
			ctx.fillStyle = this.night ? '#1a1a18' : '#fafaf7';
			ctx.fillRect(x - 24, y - 68, 48, 22);
			ctx.strokeStyle = pal.accentHex;
			ctx.lineWidth = 2;
			ctx.strokeRect(x - 24, y - 68, 48, 22);
			ctx.fillStyle = this.night ? '#f4f4f1' : '#141413';
			ctx.fillText(`${idx * 100}m`, x, y - 52);
		}
	}

	private drawPickups(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		const bob = this.reducedMotion ? 0 : Math.sin(this.animTime * 4.5) * 4;
		for (let i = 0; i < sim.pickups.length; i += 1) {
			const pk = sim.pickups[i];
			if (pk.collected || pk.x + 60 < viewLeft || pk.x - 60 > viewRight) continue;
			const key = pickupSpriteKey(pk.kind);
			const isFuel = pk.kind === 'fuel_can';
			const isPowerup =
				pk.kind === 'turbo' ||
				pk.kind === 'magnet' ||
				pk.kind === 'shield' ||
				pk.kind === 'eco_fuel';
			const sz = isFuel ? 42 : isPowerup ? 40 : pk.kind === 'coin_500' ? 36 : 30;
			const drawY = pk.y + (pk.magnetized ? 0 : bob);
			if (isFuel || isPowerup) {
				ctx.beginPath();
				ctx.arc(pk.x, drawY, sz * 0.62, 0, Math.PI * 2);
				ctx.strokeStyle = isFuel ? 'rgba(185,43,39,0.5)' : 'rgba(232,203,128,0.48)';
				ctx.lineWidth = 2;
				ctx.stroke();
			}
			ctx.drawImage(this.sprites.bitmaps[key], pk.x - sz * 0.5, drawY - sz * 0.5, sz, sz);
		}
	}

	private drawBridges(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		const plankImg = this.sprites.bitmaps.bridge_plank_wood;
		for (let i = 0; i < sim.planks.length; i += 1) {
			const p = sim.planks[i];
			if (p.x2 < viewLeft || p.x1 > viewRight || p.y > 900) continue;
			const pw = p.x2 - p.x1;
			ctx.save();
			ctx.translate((p.x1 + p.x2) * 0.5, p.y + 8);
			ctx.rotate(p.rot);
			if (!p.broken && p.loadTimer > 0) ctx.translate(Math.sin(this.animTime * 48) * 1.5, 0);
			ctx.drawImage(plankImg, -pw * 0.5, -10, pw, 22);
			ctx.restore();
		}
	}

	private drawSeesaws(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		const beamImg = this.sprites.bitmaps.seesaw_beam;
		const pivotImg = this.sprites.bitmaps.seesaw_pivot;
		for (let i = 0; i < sim.seesaws.length; i += 1) {
			const s = sim.seesaws[i];
			if (s.pivotX + s.halfLength < viewLeft || s.pivotX - s.halfLength > viewRight) continue;
			// Grounded concrete/steel footing so seesaw never floats above curved terrain
			const groundY = getTerrainFloorY(sim.activeTerrain, s.pivotX);
			if (groundY > s.pivotY + 26) {
				ctx.fillStyle = '#1e242b';
				ctx.fillRect(s.pivotX - 18, s.pivotY + 24, 36, groundY - s.pivotY + 26);
				ctx.fillStyle = '#334155';
				ctx.fillRect(s.pivotX - 2, s.pivotY + 24, 4, groundY - s.pivotY + 26);
			}
			ctx.drawImage(pivotImg, s.pivotX - 24, s.pivotY - 10, 48, 52);
			ctx.save();
			ctx.translate(s.pivotX, s.pivotY);
			ctx.rotate(s.angle);
			ctx.drawImage(beamImg, -s.halfLength, -12, s.halfLength * 2, 24);
			ctx.restore();
		}
	}

	private drawProps(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		for (let i = 0; i < sim.props.length; i += 1) {
			const pr = sim.props[i];
			if (!pr.active || pr.x + 140 < viewLeft || pr.x - 140 > viewRight) continue;
			if (pr.type === 'ramp') {
				ctx.drawImage(this.sprites.bitmaps.ramp_launch, pr.x - 68, pr.y - 46, 136, 48);
			} else if (pr.type === 'boost_pad') {
				ctx.drawImage(this.sprites.bitmaps.prop_boost_pad, pr.x - 54, pr.y - 12, 108, 16);
			} else if (pr.type === 'mud') {
				ctx.drawImage(this.sprites.bitmaps.prop_mud_patch, pr.x - 110, pr.y - 10, 220, 20);
			} else if (pr.type === 'ice') {
				ctx.drawImage(this.sprites.bitmaps.prop_ice_strip, pr.x - 110, pr.y - 8, 220, 16);
			} else if (pr.type === 'crate') {
				ctx.drawImage(this.sprites.bitmaps.prop_crush_crate, pr.x - 24, pr.y - 24, 48, 48);
			} else if (pr.type === 'barrel') {
				ctx.drawImage(this.sprites.bitmaps.prop_mine_barrel, pr.x - 20, pr.y - 26, 40, 52);
			} else if (pr.type === 'checkpoint') {
				ctx.globalAlpha = pr.triggered ? 1 : 0.65;
				ctx.drawImage(this.sprites.bitmaps.gate_checkpoint, pr.x - 24, pr.y - 106, 48, 108);
				ctx.globalAlpha = 1;
			}
		}
	}

	private drawBestAndFinishFlags(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		if (sim.mode === 'endless' && sim.bestDistanceTarget > 0) {
			const bx = sim.stage.spawn[0] + sim.bestDistanceTarget * TORQUE_PIXELS_PER_METER;
			if (bx >= viewLeft && bx <= viewRight) {
				const by = getTerrainFloorY(sim.activeTerrain, bx);
				ctx.fillStyle = '#d4ab4e';
				ctx.fillRect(bx - 2, by - 96, 4, 96);
				ctx.fillRect(bx + 2, by - 94, 52, 22);
				ctx.fillStyle = '#141413';
				ctx.font = '800 11px system-ui, sans-serif';
				ctx.textAlign = 'center';
				ctx.fillText('BEST', bx + 28, by - 79);
			}
		}
		if (
			sim.mode === 'campaign' &&
			sim.stage.finishX >= viewLeft &&
			sim.stage.finishX <= viewRight
		) {
			const fy = getTerrainFloorY(sim.activeTerrain, sim.stage.finishX);
			ctx.drawImage(
				this.sprites.bitmaps.gate_finish_flag,
				sim.stage.finishX - 28,
				fy - 144,
				56,
				148
			);
		}
	}

	private drawGhost(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		playerX: number,
		playerY: number
	): void {
		if (!this.showGhost) return;
		const ghost = sim.ghostPlayback;
		if (!ghost || ghost.length < 3 || sim.phase !== 'playing') return;
		const idx = Math.min(Math.floor(sim.elapsedSec * 20), Math.floor(ghost.length / 3) - 1);
		if (idx < 0) return;
		const base = idx * 3;
		const gx = ghost[base];
		const gy = ghost[base + 1];
		const gAngle = ghost[base + 2];
		if (Math.hypot(gx - playerX, gy - playerY) < 120) return;
		const veh = sim.getVehicle();
		const ch = this.sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey];
		const wheelImg = this.sprites.bitmaps[veh.wheelSprite as TorqueSpriteKey];
		const r = veh.wheelRadius;
		const drop = veh.wheelMountY + veh.suspensionRestLength * 0.7;
		ctx.save();
		ctx.globalAlpha = 0.28;
		ctx.translate(gx, gy);
		ctx.rotate(gAngle);
		ctx.drawImage(ch, -78, -42, 156, 76);
		ctx.drawImage(wheelImg, -veh.wheelBaseHalf - r, drop - r, r * 2, r * 2);
		ctx.drawImage(wheelImg, veh.wheelBaseHalf - r, drop - r, r * 2, r * 2);
		ctx.restore();
		ctx.save();
		ctx.font = '800 10px system-ui, sans-serif';
		ctx.textAlign = 'center';
		ctx.globalAlpha = 0.65;
		ctx.fillStyle = '#e8cb80';
		ctx.fillText('PB', gx, gy - 50);
		ctx.restore();
	}

	private drawVehicle(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		gasActive: boolean,
		rx: number,
		ry: number,
		rAngle: number,
		rearWX: number,
		rearWY: number,
		rearRot: number,
		frontWX: number,
		frontWY: number,
		frontRot: number
	): void {
		const c = sim.chassis;
		const veh = sim.getVehicle();
		const strutImg = this.sprites.bitmaps.suspension_strut;
		const cos = Math.cos(rAngle);
		const sin = Math.sin(rAngle);

		// Angle struts directly from the chassis SVG pivot dots (≈ ±0.72 * wheelBaseHalf, y ≈ +13) to each wheel hub
		const anchorY = 12;
		const drawStrut = (localX: number, wx: number, wy: number) => {
			const chassisX = localX * 0.72;
			const mx = rx + cos * chassisX - sin * anchorY;
			const my = ry + sin * chassisX + cos * anchorY;
			const dx = wx - mx;
			const dy = wy - my;
			ctx.save();
			ctx.translate(mx, my);
			ctx.rotate(Math.atan2(dy, dx) - Math.PI * 0.5);
			ctx.drawImage(strutImg, -10, -2, 20, Math.max(18, Math.hypot(dx, dy) + 2));
			ctx.restore();
		};
		drawStrut(-veh.wheelBaseHalf, rearWX, rearWY);
		drawStrut(veh.wheelBaseHalf, frontWX, frontWY);

		ctx.save();
		ctx.translate(rx, ry);
		ctx.rotate(rAngle);
		if ((gasActive || c.boostTimer > 0 || sim.powerups.turbo > 0) && sim.phase === 'playing') {
			const scaleF = sim.powerups.turbo > 0 ? 1.85 : c.boostTimer > 0 ? 1.55 : 0.92;
			ctx.drawImage(this.sprites.bitmaps.fx_exhaust_flame, -108 * scaleF, -6, 48 * scaleF, 26);
		}
		// Spring-damped driver helmet bobble with amber danger flash when close to flipping
		ctx.save();
		ctx.translate(veh.helmetOffset[0], veh.helmetOffset[1]);
		ctx.rotate(sim.headAngle);
		if (sim.stunts.neckDanger) {
			ctx.beginPath();
			ctx.arc(0, 0, 21, 0, Math.PI * 2);
			ctx.strokeStyle = 'rgba(224,90,85,0.86)';
			ctx.lineWidth = 3;
			ctx.stroke();
		}
		ctx.drawImage(this.sprites.bitmaps.driver_helmet, -15, -15, 30, 30);
		ctx.restore();

		const squash = 1 - sim.landingSquash * 0.14;
		ctx.scale(1 + sim.landingSquash * 0.08, squash);
		ctx.drawImage(this.sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey], -78, -42, 156, 76);

		// Active powerup world auras (compact, crisp, never swallows scenery)
		if (sim.powerups.shield > 0) {
			ctx.beginPath();
			ctx.arc(0, -2, 82, 0, Math.PI * 2);
			ctx.strokeStyle = 'rgba(124,170,224,0.72)';
			ctx.lineWidth = 2.5;
			ctx.stroke();
		}
		if (sim.powerups.magnet > 0) {
			ctx.save();
			ctx.strokeStyle = 'rgba(219,140,90,0.68)';
			ctx.lineWidth = 2.5;
			const pulse = this.reducedMotion ? 74 : 72 + Math.sin(this.animTime * 8) * 3;
			ctx.beginPath();
			ctx.arc(0, -4, pulse, -0.55, 0.55);
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(0, -4, pulse, Math.PI - 0.55, Math.PI + 0.55);
			ctx.stroke();
			ctx.restore();
		}
		ctx.restore();

		const r = veh.wheelRadius;
		const wheelImg = this.sprites.bitmaps[veh.wheelSprite as TorqueSpriteKey];
		ctx.save();
		ctx.translate(rearWX, rearWY);
		ctx.rotate(rearRot);
		ctx.drawImage(wheelImg, -r, -r, r * 2, r * 2);
		ctx.restore();
		ctx.save();
		ctx.translate(frontWX, frontWY);
		ctx.rotate(frontRot);
		ctx.drawImage(wheelImg, -r, -r, r * 2, r * 2);
		ctx.restore();

		// World-space LOW FUEL / EMPTY / NECK! badges right above the car so eyes stay on the road
		if (sim.phase === 'playing') {
			const showEmpty = sim.pickups.length > 0 && sim.fuel <= 0;
			const showLow = sim.pickups.length > 0 && !showEmpty && sim.fuel <= 25;
			if (showEmpty || showLow) {
				const pulse = this.reducedMotion
					? 1
					: 0.72 + Math.abs(Math.sin(this.animTime * 8.5)) * 0.28;
				ctx.save();
				ctx.globalAlpha = pulse;
				const label = showEmpty ? 'EMPTY! COASTING' : `LOW FUEL ${Math.round(sim.fuel)}%`;
				ctx.font = '900 13px system-ui, sans-serif';
				const w = ctx.measureText(label).width + 18;
				const bx = rx - w * 0.5;
				const by = ry - 94;
				ctx.fillStyle = showEmpty ? '#7a1917' : '#b92b27';
				ctx.beginPath();
				ctx.roundRect(bx, by, w, 24, 12);
				ctx.fill();
				ctx.strokeStyle = '#ffd5d3';
				ctx.lineWidth = 1.5;
				ctx.stroke();
				ctx.fillStyle = '#fff';
				ctx.textAlign = 'center';
				ctx.fillText(label, rx, by + 16);
				ctx.restore();
			} else if (sim.stunts.neckDanger) {
				ctx.save();
				ctx.font = '900 12px system-ui, sans-serif';
				const label = '⚠ TILT!';
				const w = ctx.measureText(label).width + 14;
				const by = ry - 92;
				ctx.fillStyle = 'rgba(20,20,19,0.88)';
				ctx.beginPath();
				ctx.roundRect(rx - w * 0.5, by, w, 22, 11);
				ctx.fill();
				ctx.strokeStyle = '#e06863';
				ctx.lineWidth = 1.5;
				ctx.stroke();
				ctx.fillStyle = '#f2b2ae';
				ctx.textAlign = 'center';
				ctx.fillText(label, rx, by + 15);
				ctx.restore();
			}
		}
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
						? 'fx_explosion_ring'
						: p.kind === 'spark'
							? 'fx_spark_burst'
							: p.kind === 'flame'
								? 'fx_exhaust_flame'
								: 'fx_dust_puff';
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
			(speedFactor > 0.72 || sim.powerups.turbo > 0)
		) {
			ctx.strokeStyle = 'rgba(244,244,238,0.16)';
			ctx.lineWidth = 2;
			ctx.beginPath();
			for (let i = 0; i < 6; i += 1) {
				const lx = this.cssW * 1.4 - ((this.animTime * 980 + i * 240) % (this.cssW * 1.4));
				const ly = 60 + i * ((this.cssH - 120) / 5);
				ctx.moveTo(lx, ly);
				ctx.lineTo(lx + 72, ly);
			}
			ctx.stroke();
		}
		if (sim.phase === 'playing' && sim.pickups.length > 0 && sim.fuel <= 25) {
			const alpha = this.reducedMotion ? 0.16 : 0.14 + Math.abs(Math.sin(this.animTime * 7)) * 0.2;
			ctx.strokeStyle = `rgba(185,43,39,${alpha.toFixed(3)})`;
			ctx.lineWidth = 14;
			ctx.strokeRect(7, 7, this.cssW - 14, this.cssH - 14);
		}
	}

	public dispose(): void {
		this.canvas.width = 0;
		this.canvas.height = 0;
		this.canvas.remove();
	}
}
