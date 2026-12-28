import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import { FLIP_SLICE_FLOOR_Y, FLIP_SLICE_WORLD_H } from '#lib/games/flip-slice/game/constants.js';
import {
	computeBladeEndpoints,
	type BladeEndpoints,
	type FlipSliceSimulation
} from '#lib/games/flip-slice/game/simulation.js';
import type { FlipSliceBiomeId, TargetKind } from '#lib/games/flip-slice/game/types.js';
import type {
	BakedFlipSliceSprites,
	FlipSliceSpriteKey
} from '#lib/games/flip-slice/renderer/assets/svg-sprites.js';

interface BiomePalette {
	readonly bgTopNight: string;
	readonly bgBotNight: string;
	readonly bgTopDay: string;
	readonly bgBotDay: string;
	readonly pillarNight: string;
	readonly pillarDay: string;
	readonly accent: string;
}

const BIOME_PALETTES: Readonly<Record<FlipSliceBiomeId, BiomePalette>> = {
	steel: {
		bgTopNight: '#121211',
		bgBotNight: '#1c1d1f',
		bgTopDay: '#f5f5f2',
		bgBotDay: '#e6e8ec',
		pillarNight: '#232528',
		pillarDay: '#d8dce3',
		accent: '#b92b27'
	},
	foundry: {
		bgTopNight: '#171211',
		bgBotNight: '#241915',
		bgTopDay: '#f6f2ed',
		bgBotDay: '#eaded3',
		pillarNight: '#2d201a',
		pillarDay: '#decbbd',
		accent: '#c8712f'
	},
	dojo: {
		bgTopNight: '#121417',
		bgBotNight: '#1a2026',
		bgTopDay: '#f3f5f6',
		bgBotDay: '#dfe5ea',
		pillarNight: '#222b33',
		pillarDay: '#cdd6de',
		accent: '#9f221f'
	}
};

function targetSpriteKey(kind: TargetKind): FlipSliceSpriteKey {
	if (kind === 'alloy_cylinder') return 'target_alloy_cylinder';
	if (kind === 'crystal_prism') return 'target_crystal_prism';
	if (kind === 'combo_orb') return 'target_combo_orb';
	if (kind === 'armored_core') return 'target_armored_core';
	if (kind === 'coin_stack') return 'target_coin_stack';
	return 'target_neon_cube';
}

export class FlipSliceCanvasRenderer {
	public readonly canvas: HTMLCanvasElement;
	private readonly ctx: CanvasRenderingContext2D;
	private readonly sprites: BakedFlipSliceSprites;
	private readonly host: HTMLElement;
	private cssW = 960;
	private cssH = 600;
	private dpr = 1;
	private night = true;
	private camX = 0;
	private shakeMag = 0;
	private shakeTimer = 0;
	private shakeTotal = 0.01;
	private pulseTime = 0;
	private cachedGrad: CanvasGradient | null = null;
	private cachedGradKey = '';
	private readonly interpEnds: BladeEndpoints = { tipX: 0, tipY: 0, baseX: 0, baseY: 0 };

	constructor(host: HTMLElement, sprites: BakedFlipSliceSprites) {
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

	public resetCamera(sim: FlipSliceSimulation): void {
		const scale = this.cssH / FLIP_SLICE_WORLD_H;
		const worldVisibleW = this.cssW / scale;
		this.camX = sim.blade.x - worldVisibleW * 0.28;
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

	public render(sim: FlipSliceSimulation, dt: number, shakeEnabled: boolean, alpha = 1): void {
		this.pulseTime += dt;
		const t = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
		const b = sim.blade;
		const renderX = b.stuck ? b.x : b.prevX + (b.x - b.prevX) * t;
		const renderY = b.stuck ? b.y : b.prevY + (b.y - b.prevY) * t;
		const renderAngle = b.stuck ? b.angle : b.prevAngle + (b.angle - b.prevAngle) * t;

		const ctx = this.ctx;
		const scale = this.cssH / FLIP_SLICE_WORLD_H;
		const worldVisibleW = this.cssW / scale;
		const targetCamX = renderX - worldVisibleW * 0.28;
		const camLerp = 1 - Math.exp(-12 * dt);
		this.camX += (targetCamX - this.camX) * camLerp;

		let sx = 0;
		let sy = 0;
		if (this.shakeTimer > 0) {
			this.shakeTimer = Math.max(0, this.shakeTimer - dt);
			if (shakeEnabled) {
				const falloff = this.shakeTimer / Math.max(0.01, this.shakeTotal);
				sx = Math.sin(this.pulseTime * 95) * this.shakeMag * falloff;
				sy = Math.cos(this.pulseTime * 117) * this.shakeMag * falloff;
			}
		}

		ctx.save();
		ctx.scale(this.dpr, this.dpr);
		const pal = BIOME_PALETTES[sim.stage.biome];
		this.drawBackdrop(ctx, sim.stage.biome, pal, worldVisibleW, scale);

		ctx.save();
		ctx.scale(scale, scale);
		ctx.translate(-this.camX + sx, sy);
		this.drawFloorLine(ctx, pal, this.camX, worldVisibleW);
		this.drawFinishTower(ctx, sim, worldVisibleW);
		this.drawGates(ctx, sim, worldVisibleW);
		this.drawPlatformsAndHazards(ctx, sim, worldVisibleW);
		this.drawTargets(ctx, sim, worldVisibleW);
		this.drawSplitHalves(ctx, sim);
		this.drawTrail(ctx, sim, renderX, renderY, renderAngle);
		this.drawBlade(ctx, sim, renderX, renderY, renderAngle);
		this.drawParticles(ctx, sim);
		this.drawPopups(ctx, sim);
		ctx.restore();
		ctx.restore();
	}

	private drawBackdrop(
		ctx: CanvasRenderingContext2D,
		biome: FlipSliceBiomeId,
		pal: BiomePalette,
		worldVisibleW: number,
		scale: number
	): void {
		const gradKey = `${biome}:${this.night ? 1 : 0}:${this.cssH}`;
		if (!this.cachedGrad || this.cachedGradKey !== gradKey) {
			const grad = ctx.createLinearGradient(0, 0, 0, this.cssH);
			grad.addColorStop(0, this.night ? pal.bgTopNight : pal.bgTopDay);
			grad.addColorStop(1, this.night ? pal.bgBotNight : pal.bgBotDay);
			this.cachedGrad = grad;
			this.cachedGradKey = gradKey;
		}
		ctx.fillStyle = this.cachedGrad;
		ctx.fillRect(0, 0, this.cssW, this.cssH);

		// Distant architectural pillars (0.2x parallax)
		ctx.fillStyle = this.night ? pal.pillarNight : pal.pillarDay;
		ctx.globalAlpha = this.night ? 0.52 : 0.45;
		const farSpan = 260;
		const farOffset = -(this.camX * 0.2) % farSpan;
		for (let x = farOffset - farSpan; x < worldVisibleW + farSpan; x += farSpan) {
			const px = x * scale;
			const pw = 68 * scale;
			const ph = (240 + Math.abs(Math.sin(x * 0.013)) * 180) * scale;
			ctx.fillRect(px, this.cssH - ph, pw, ph);
		}

		// Mid-field horizontal structural beams (0.5x parallax)
		ctx.globalAlpha = this.night ? 0.2 : 0.22;
		ctx.fillRect(0, 96 * scale, this.cssW, 6 * scale);
		ctx.fillRect(0, 310 * scale, this.cssW, 4 * scale);

		const midSpan = 180;
		const midOffset = -(this.camX * 0.5) % midSpan;
		ctx.globalAlpha = this.night ? 0.35 : 0.28;
		for (let x = midOffset - midSpan; x < worldVisibleW + midSpan; x += midSpan) {
			ctx.fillRect(x * scale, 0, 3 * scale, this.cssH);
		}
		ctx.globalAlpha = 1;
	}

	private drawFloorLine(
		ctx: CanvasRenderingContext2D,
		pal: BiomePalette,
		camX: number,
		worldVisibleW: number
	): void {
		ctx.strokeStyle = this.night ? 'rgba(244,244,241,0.12)' : 'rgba(20,20,19,0.12)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(camX - 40, FLIP_SLICE_FLOOR_Y + 4);
		ctx.lineTo(camX + worldVisibleW + 40, FLIP_SLICE_FLOOR_Y + 4);
		ctx.stroke();

		// Subtle danger plane glow bar far below pads
		ctx.fillStyle = pal.accent;
		ctx.globalAlpha = 0.16;
		ctx.fillRect(camX - 40, 588, worldVisibleW + 80, 14);
		ctx.globalAlpha = 1;
	}

	private drawPlatformsAndHazards(
		ctx: CanvasRenderingContext2D,
		sim: FlipSliceSimulation,
		worldVisibleW: number
	): void {
		const list = sim.stage.platformsAndHazards;
		const cullRight = this.camX + worldVisibleW + 160;
		for (let i = 0; i < list.length; i += 1) {
			const p = list[i];
			if (p.x + p.width < this.camX - 120 || p.x - p.width > cullRight) continue;
			let key: FlipSliceSpriteKey = 'platform_landing_pad';
			if (p.kind === 'bounce_pad') key = 'platform_bounce_pad';
			else if (p.kind === 'spike_beam') key = 'hazard_spike_beam';
			else if (p.kind === 'steel_anvil') key = 'hazard_steel_anvil';
			else if (p.kind === 'laser_barrier') key = 'hazard_laser_barrier';
			const img = this.sprites.bitmaps[key];
			ctx.save();
			if (p.kind === 'laser_barrier') {
				ctx.globalAlpha = 0.78 + Math.sin(this.pulseTime * 14 + p.x) * 0.22;
			}
			ctx.drawImage(img, p.x - p.width * 0.5, p.y - p.height * 0.5, p.width, p.height);
			ctx.restore();
		}
	}

	private drawGates(
		ctx: CanvasRenderingContext2D,
		sim: FlipSliceSimulation,
		worldVisibleW: number
	): void {
		const cullRight = this.camX + worldVisibleW + 120;
		for (let i = 0; i < sim.gates.length; i += 1) {
			const g = sim.gates[i];
			if (g.x < this.camX - 100 || g.x > cullRight) continue;
			const key: FlipSliceSpriteKey =
				g.multiplier === 10
					? 'gate_multiplier_x10'
					: g.multiplier === 5
						? 'gate_multiplier_x5'
						: 'gate_multiplier_x2';
			ctx.save();
			ctx.globalAlpha = g.triggered ? 0.28 : 0.96;
			ctx.drawImage(this.sprites.bitmaps[key], g.x - 26, g.y - g.height * 0.5, 52, g.height);
			ctx.restore();
		}
	}

	private drawFinishTower(
		ctx: CanvasRenderingContext2D,
		sim: FlipSliceSimulation,
		worldVisibleW: number
	): void {
		const fx = sim.stage.finishTowerX;
		if (fx < this.camX - 120 || fx > this.camX + worldVisibleW + 180) return;
		ctx.drawImage(this.sprites.bitmaps.finish_bonus_tower, fx - 24, 18, 92, 540);
		ctx.save();
		ctx.font = '700 18px system-ui, -apple-system, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		const segs = sim.stage.finishTowerSegments;
		for (let i = 0; i < segs.length; i += 1) {
			const s = segs[i];
			const cy = (s.yMin + Math.min(558, s.yMax)) * 0.5;
			ctx.fillStyle = s.mult >= 10 ? '#fef08a' : '#f4f4f1';
			ctx.fillText(s.label, fx + 22, cy);
		}
		ctx.restore();
	}

	private drawTargets(
		ctx: CanvasRenderingContext2D,
		sim: FlipSliceSimulation,
		worldVisibleW: number
	): void {
		const cullRight = this.camX + worldVisibleW + 100;
		for (let i = 0; i < sim.targets.length; i += 1) {
			const t = sim.targets[i];
			if (t.sliced || t.x < this.camX - 90 || t.x > cullRight) continue;
			const size = t.radius * 2.25;
			const img = this.sprites.bitmaps[targetSpriteKey(t.kind)];
			ctx.save();
			ctx.translate(t.x, t.y);
			if (t.kind === 'crystal_prism' || t.kind === 'combo_orb') {
				ctx.rotate(Math.sin(this.pulseTime * 2.8 + t.originX * 0.02) * 0.14);
			}
			ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
			ctx.restore();
		}
	}

	private drawSplitHalves(ctx: CanvasRenderingContext2D, sim: FlipSliceSimulation): void {
		const leftImg = this.sprites.bitmaps.target_neon_cube_half_l;
		const rightImg = this.sprites.bitmaps.target_neon_cube_half_r;
		for (let i = 0; i < sim.halves.length; i += 1) {
			const h = sim.halves[i];
			if (!h.active) continue;
			ctx.save();
			ctx.globalAlpha = Math.max(0, h.alpha);
			ctx.translate(h.x, h.y);
			ctx.rotate(h.rot);
			const img = h.side === 'left' ? leftImg : rightImg;
			ctx.drawImage(img, -h.size * 0.5, -h.size * 0.5, h.size, h.size);
			ctx.restore();
		}
	}

	private drawTrail(
		ctx: CanvasRenderingContext2D,
		sim: FlipSliceSimulation,
		renderX: number,
		renderY: number,
		renderAngle: number
	): void {
		const trail = sim.trail;
		const len = trail.length;
		if (len === 0) return;
		const spec = sim.getBladeProfile();
		computeBladeEndpoints(renderX, renderY, renderAngle, spec.bladeLength, this.interpEnds);

		let prevX = 0;
		let prevY = 0;
		let hasPrev = false;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';

		// Walk oldest -> newest ring slots so segments form one seamless tapered tip arc
		const start = sim.trailCursor;
		for (let offset = 0; offset < len; offset += 1) {
			const tp = trail[(start + offset) % len];
			if (!tp.active) continue;
			if (hasPrev) {
				const life = 1 - tp.age;
				ctx.strokeStyle = tp.fever ? '#d4ab4e' : spec.accent;
				ctx.globalAlpha = life * (tp.fever ? 0.58 : 0.38);
				ctx.lineWidth = life * (tp.fever ? 11 : 6.5);
				ctx.beginPath();
				ctx.moveTo(prevX, prevY);
				ctx.lineTo(tp.tipX, tp.tipY);
				ctx.stroke();
			}
			prevX = tp.tipX;
			prevY = tp.tipY;
			hasPrev = true;
		}
		if (hasPrev && !sim.blade.stuck) {
			ctx.strokeStyle = sim.feverActive ? '#d4ab4e' : spec.accent;
			ctx.globalAlpha = sim.feverActive ? 0.62 : 0.42;
			ctx.lineWidth = sim.feverActive ? 11 : 6.5;
			ctx.beginPath();
			ctx.moveTo(prevX, prevY);
			ctx.lineTo(this.interpEnds.tipX, this.interpEnds.tipY);
			ctx.stroke();
		}
		ctx.globalAlpha = 1;
	}

	private drawBlade(
		ctx: CanvasRenderingContext2D,
		sim: FlipSliceSimulation,
		renderX: number,
		renderY: number,
		renderAngle: number
	): void {
		const spec = sim.getBladeProfile();
		const sprite = this.sprites.bitmaps[spec.sprite as FlipSliceSpriteKey];
		const drawH = spec.bladeLength * 1.15;
		const drawW = drawH * (sprite.width / Math.max(1, sprite.height));

		ctx.save();
		ctx.translate(renderX, renderY);
		ctx.rotate(renderAngle);
		if (sim.feverActive) {
			ctx.globalAlpha = 0.72 + Math.sin(this.pulseTime * 18) * 0.16;
			ctx.drawImage(
				this.sprites.bitmaps.fx_fever_flame,
				-drawW * 1.45,
				-drawH * 0.72,
				drawW * 2.9,
				drawH * 1.2
			);
			ctx.globalAlpha = 1;
		}
		if (!sim.blade.stuck && Math.abs(sim.blade.angularVel) > 9) {
			ctx.globalAlpha = 0.45;
			ctx.drawImage(
				this.sprites.bitmaps.fx_slash_arc,
				-drawH * 0.62,
				-drawH * 0.62,
				drawH * 1.24,
				drawH * 1.24
			);
			ctx.globalAlpha = 1;
		}
		ctx.drawImage(sprite, -drawW * 0.5, -drawH * 0.55, drawW, drawH);
		ctx.restore();
	}

	private drawParticles(ctx: CanvasRenderingContext2D, sim: FlipSliceSimulation): void {
		const flashImg = this.sprites.bitmaps.fx_slice_flash;
		const sparkImg = this.sprites.bitmaps.fx_shatter_spark;
		for (let i = 0; i < sim.particles.length; i += 1) {
			const p = sim.particles[i];
			if (!p.active) continue;
			const ratio = p.life / Math.max(0.01, p.maxLife);
			ctx.save();
			ctx.globalAlpha = ratio;
			ctx.translate(p.x, p.y);
			ctx.rotate(p.angle);
			if (p.kind === 'flash') {
				const sz = p.size * (1.25 - ratio * 0.35);
				ctx.drawImage(flashImg, -sz, -sz * 0.25, sz * 2, sz * 0.5);
			} else {
				const sz = p.size * 3.2;
				ctx.drawImage(sparkImg, -sz * 0.5, -sz * 0.5, sz, sz);
			}
			ctx.restore();
		}
	}

	private drawPopups(ctx: CanvasRenderingContext2D, sim: FlipSliceSimulation): void {
		ctx.save();
		ctx.font = '800 18px system-ui, -apple-system, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		for (let i = 0; i < sim.popups.length; i += 1) {
			const pop = sim.popups[i];
			if (!pop.active) continue;
			const alpha = pop.life / Math.max(0.01, pop.maxLife);
			ctx.globalAlpha = alpha;
			ctx.fillStyle = this.night ? 'rgba(18,18,17,0.8)' : 'rgba(245,245,242,0.85)';
			ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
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
