import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import { TORQUE_WORLD_H } from '#lib/games/torque-trials/game/constants.js';
import type { TorqueTrialsSimulation } from '#lib/games/torque-trials/game/simulation.js';
import { getTerrainFloorY } from '#lib/games/torque-trials/game/terrain.js';
import type {
	BakedTorqueSprites,
	TorqueSpriteKey
} from '#lib/games/torque-trials/renderer/assets/svg-sprites.js';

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
	private camX = 0;
	private camY = 300;
	private camZoom = 1;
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

	public resetCamera(sim: TorqueTrialsSimulation): void {
		const c = sim.chassis;
		this.camX = c.x + clamp(c.vx * 0.45, -80, 320);
		this.camY = c.y - 60;
		this.camZoom = 0.96;
		this.shakeMag = 0;
		this.shakeTimer = 0;
	}

	public triggerShake(mag: number, duration: number): void {
		if (mag <= 0 || duration <= 0) return;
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
		const rAngle = c.prevAngle + (c.angle - c.prevAngle) * t;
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

		const camLerp = 1 - Math.exp(-9.5 * dt);
		this.camX += (targetX - this.camX) * camLerp;
		this.camY += (targetY - this.camY) * (1 - Math.exp(-6.8 * dt));
		this.camZoom += (targetZoom - this.camZoom) * (1 - Math.exp(-4.2 * dt));

		let sx = 0;
		let sy = 0;
		if (this.shakeTimer > 0) {
			this.shakeTimer = Math.max(0, this.shakeTimer - dt);
			if (shakeEnabled) {
				const falloff = this.shakeTimer / Math.max(0.01, this.shakeTotal);
				sx = Math.sin(this.animTime * 95) * this.shakeMag * falloff;
				sy = Math.cos(this.animTime * 119) * this.shakeMag * falloff;
			}
		}

		const baseScale = (this.cssH / TORQUE_WORLD_H) * this.camZoom;
		const viewLeft = this.camX - (this.cssW * 0.42) / baseScale - 200;
		const viewRight = this.camX + (this.cssW * 0.75) / baseScale + 200;

		ctx.save();
		ctx.scale(this.dpr, this.dpr);
		this.drawSkyAndParallax(ctx, sim.stage.difficulty);

		ctx.save();
		ctx.translate(this.cssW * 0.34 + sx, this.cssH * 0.54 + sy);
		ctx.scale(baseScale, baseScale);
		ctx.translate(-this.camX, -this.camY);

		this.drawTerrain(ctx, sim, viewLeft, viewRight);
		this.drawProps(ctx, sim, viewLeft, viewRight);
		this.drawBridges(ctx, sim, viewLeft, viewRight);
		this.drawSeesaws(ctx, sim, viewLeft, viewRight);
		this.drawFinishFlag(ctx, sim, viewLeft, viewRight);
		this.drawGhost(ctx, sim);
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
		ctx.restore();
	}

	private drawSkyAndParallax(
		ctx: CanvasRenderingContext2D,
		diff: 'normal' | 'hard' | 'expert'
	): void {
		const gradKey = `${diff}:${this.night ? 1 : 0}:${this.cssH}`;
		if (!this.cachedGrad || this.cachedGradKey !== gradKey) {
			const grad = ctx.createLinearGradient(0, 0, 0, this.cssH);
			if (this.night) {
				grad.addColorStop(0, diff === 'expert' ? '#141319' : '#121211');
				grad.addColorStop(1, diff === 'hard' ? '#1c1d23' : '#211c18');
			} else {
				grad.addColorStop(0, diff === 'hard' ? '#e7eef4' : '#f4f2ec');
				grad.addColorStop(1, diff === 'expert' ? '#dfd9d2' : '#e6ddd2');
			}
			this.cachedGrad = grad;
			this.cachedGradKey = gradKey;
		}
		ctx.fillStyle = this.cachedGrad;
		ctx.fillRect(0, 0, this.cssW, this.cssH);

		// Far canyon mesas (0.18x parallax)
		ctx.fillStyle = this.night ? '#1c1b1a' : '#d8cfc4';
		ctx.beginPath();
		ctx.moveTo(0, this.cssH);
		for (let x = 0; x <= this.cssW + 48; x += 48) {
			const wx = x + this.camX * 0.18;
			const h = this.cssH * 0.58 + Math.sin(wx * 0.004) * 58 + Math.cos(wx * 0.011) * 20;
			ctx.lineTo(x, h);
		}
		ctx.lineTo(this.cssW, this.cssH);
		ctx.closePath();
		ctx.fill();

		// Mid ridge (0.4x parallax)
		ctx.fillStyle = this.night ? '#25211e' : '#c8bdb0';
		ctx.beginPath();
		ctx.moveTo(0, this.cssH);
		for (let x = 0; x <= this.cssW + 36; x += 36) {
			const wx = x + this.camX * 0.4;
			const h = this.cssH * 0.72 + Math.sin(wx * 0.007 + 1.4) * 42;
			ctx.lineTo(x, h);
		}
		ctx.lineTo(this.cssW, this.cssH);
		ctx.closePath();
		ctx.fill();
	}

	private drawTerrain(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		const pts = sim.stage.terrain;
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
				ctx.moveTo(p.x - 400, 960);
				ctx.lineTo(p.x - 400, p.y);
				started = true;
			}
			ctx.lineTo(p.x, p.y);
			lastX = p.x;
		}
		if (!started) return;
		const lastPt = pts[pts.length - 1];
		if (lastX >= lastPt.x) ctx.lineTo(lastX + 900, lastPt.y);
		ctx.lineTo(lastX + 900, 960);
		ctx.closePath();
		ctx.fillStyle = this.night ? '#2a2420' : '#8b7b6c';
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
		ctx.strokeStyle = this.night ? '#db8c5a' : '#8a461c';
		ctx.lineWidth = 6;
		ctx.lineJoin = 'round';
		ctx.stroke();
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
			if (!p.broken && p.loadTimer > 0) {
				ctx.translate(Math.sin(this.animTime * 48) * 1.5, 0);
			}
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
			if (!pr.active || pr.x + 120 < viewLeft || pr.x - 120 > viewRight) continue;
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
				ctx.save();
				ctx.globalAlpha = pr.triggered ? 1 : 0.65;
				ctx.drawImage(this.sprites.bitmaps.gate_checkpoint, pr.x - 24, pr.y - 106, 48, 108);
				ctx.restore();
			}
		}
	}

	private drawFinishFlag(
		ctx: CanvasRenderingContext2D,
		sim: TorqueTrialsSimulation,
		viewLeft: number,
		viewRight: number
	): void {
		if (sim.stage.finishX < viewLeft || sim.stage.finishX > viewRight) return;
		const fy = getTerrainFloorY(sim.stage.terrain, sim.stage.finishX);
		ctx.drawImage(this.sprites.bitmaps.gate_finish_flag, sim.stage.finishX - 28, fy - 144, 56, 148);
	}

	private drawGhost(ctx: CanvasRenderingContext2D, sim: TorqueTrialsSimulation): void {
		const ghost = sim.ghostPlayback;
		if (!ghost || ghost.length < 3 || sim.phase !== 'playing') return;
		const sampleIdx = Math.min(Math.floor(sim.elapsedSec * 20), Math.floor(ghost.length / 3) - 1);
		if (sampleIdx < 0) return;
		const base = sampleIdx * 3;
		const veh = sim.getVehicle();
		ctx.save();
		ctx.globalAlpha = 0.28;
		ctx.translate(ghost[base], ghost[base + 1]);
		ctx.rotate(ghost[base + 2]);
		const ch = this.sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey];
		ctx.drawImage(ch, -78, -42, 156, 76);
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
		const wheelImg = this.sprites.bitmaps[veh.wheelSprite as TorqueSpriteKey];
		const chassisImg = this.sprites.bitmaps[veh.chassisSprite as TorqueSpriteKey];
		const cos = Math.cos(rAngle);
		const sin = Math.sin(rAngle);

		// Suspension struts from chassis mount to wheel hub
		const drawStrut = (localX: number, wx: number, wy: number) => {
			const mx = rx + cos * localX - sin * veh.wheelMountY;
			const my = ry + sin * localX + cos * veh.wheelMountY;
			const dx = wx - mx;
			const dy = wy - my;
			const len = Math.max(12, Math.hypot(dx, dy));
			const ang = Math.atan2(dy, dx) - Math.PI * 0.5;
			ctx.save();
			ctx.translate(mx, my);
			ctx.rotate(ang);
			ctx.drawImage(strutImg, -9, 0, 18, len);
			ctx.restore();
		};
		drawStrut(-veh.wheelBaseHalf, rearWX, rearWY);
		drawStrut(veh.wheelBaseHalf, frontWX, frontWY);

		// Chassis, exhaust flame, and helmet
		ctx.save();
		ctx.translate(rx, ry);
		ctx.rotate(rAngle);
		if ((gasActive || c.boostTimer > 0) && sim.phase === 'playing') {
			const scaleF = c.boostTimer > 0 ? 1.55 : 0.9 + Math.sin(this.animTime * 45) * 0.15;
			ctx.drawImage(this.sprites.bitmaps.fx_exhaust_flame, -108 * scaleF, -6, 48 * scaleF, 26);
		}
		ctx.drawImage(
			this.sprites.bitmaps.driver_helmet,
			veh.helmetOffset[0] - 15,
			veh.helmetOffset[1] - 15,
			30,
			30
		);
		ctx.drawImage(chassisImg, -78, -42, 156, 76);
		ctx.restore();

		// Wheels
		const r = veh.wheelRadius;
		const drawWheel = (wx: number, wy: number, rot: number) => {
			ctx.save();
			ctx.translate(wx, wy);
			ctx.rotate(rot);
			ctx.drawImage(wheelImg, -r, -r, r * 2, r * 2);
			ctx.restore();
		};
		drawWheel(rearWX, rearWY, rearRot);
		drawWheel(frontWX, frontWY, frontRot);
	}

	private drawParticles(ctx: CanvasRenderingContext2D, sim: TorqueTrialsSimulation): void {
		for (let i = 0; i < sim.particles.length; i += 1) {
			const p = sim.particles[i];
			if (!p.active) continue;
			const ratio = p.life / Math.max(0.01, p.maxLife);
			const key: TorqueSpriteKey =
				p.kind === 'ring'
					? 'fx_explosion_ring'
					: p.kind === 'spark'
						? 'fx_spark_burst'
						: p.kind === 'flame'
							? 'fx_exhaust_flame'
							: 'fx_dust_puff';
			const sz = p.kind === 'ring' ? p.size * (2.6 - ratio * 1.4) : p.size * 2.2;
			ctx.save();
			ctx.globalAlpha = ratio;
			ctx.drawImage(this.sprites.bitmaps[key], p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
			ctx.restore();
		}
	}

	private drawPopups(ctx: CanvasRenderingContext2D, sim: TorqueTrialsSimulation): void {
		ctx.save();
		ctx.font = '800 18px system-ui, -apple-system, sans-serif';
		ctx.textAlign = 'center';
		for (let i = 0; i < sim.popups.length; i += 1) {
			const pop = sim.popups[i];
			if (!pop.active) continue;
			ctx.globalAlpha = pop.life / Math.max(0.01, pop.maxLife);
			ctx.fillStyle = pop.color;
			ctx.fillText(pop.text, pop.x, pop.y);
		}
		ctx.restore();
	}

	public dispose(): void {
		this.canvas.width = 0;
		this.canvas.height = 0;
		this.canvas.remove();
	}
}
