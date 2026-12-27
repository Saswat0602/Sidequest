import {
	beginViewportFrame,
	mapClientToLogical,
	observeCanvasViewport,
	type CanvasViewportOptions
} from '#lib/platform/display/canvas-viewport.js';
import type { RuntimeFailureHandler } from '#lib/platform/engine/runtime-recovery.js';
import {
	BALL_RADIUS,
	BRICK_GAP,
	CELL_H,
	CELL_W,
	CHAMBER_HEIGHT,
	CHAMBER_PAD_TOP,
	CHAMBER_WIDTH,
	DANGER_ROW,
	GRID_COLS,
	LAUNCH_Y,
	MAX_BALLS,
	MAX_BRICKS,
	MAX_LASER_FLASHES,
	MAX_PARTICLES,
	MAX_PICKUPS,
	MAX_POPUPS
} from '#lib/games/ricochet-breaker/game/constants.js';
import type { RicochetSimulation } from '#lib/games/ricochet-breaker/game/simulation.js';

const VIEWPORT_OPTIONS: CanvasViewportOptions = {
	logicalWidth: CHAMBER_WIDTH,
	logicalHeight: CHAMBER_HEIGHT,
	letterbox: true
};

interface Palette {
	readonly bgOuter: string;
	readonly chamber: string;
	readonly gridLine: string;
	readonly frameStroke: string;
	readonly ink: string;
	readonly ball: string;
	readonly ballTrail: string;
	readonly aim: string;
	readonly launcher: string;
	readonly landingRing: string;
	readonly danger: string;
}

const NIGHT_PALETTE: Palette = {
	bgOuter: '#121211',
	chamber: '#181817',
	gridLine: 'rgba(255,255,255,0.035)',
	frameStroke: '#2c2c28',
	ink: '#f4f4f1',
	ball: '#f4f4f1',
	ballTrail: 'rgba(244,244,241,0.22)',
	aim: '#e2c275',
	launcher: '#62b38a',
	landingRing: 'rgba(98,179,138,0.65)',
	danger: '#e05a55'
};

const DAY_PALETTE: Palette = {
	bgOuter: '#f5f5f2',
	chamber: '#ffffff',
	gridLine: 'rgba(20,20,19,0.05)',
	frameStroke: '#dcdcd6',
	ink: '#141413',
	ball: '#141413',
	ballTrail: 'rgba(20,20,19,0.18)',
	aim: '#a95826',
	launcher: '#1f6e4a',
	landingRing: 'rgba(31,110,74,0.6)',
	danger: '#b92b27'
};

function brickColorForHp(
	hp: number,
	kind: 'normal' | 'armored' | 'bomb',
	isNight: boolean
): string {
	if (kind === 'bomb') return isNight ? '#b9612f' : '#a95826';
	if (kind === 'armored') return isNight ? '#44596e' : '#3b4d5e';
	if (hp >= 30) return isNight ? '#9e3e3a' : '#8f2e2b';
	if (hp >= 18) return isNight ? '#a95e32' : '#964e24';
	if (hp >= 10) return isNight ? '#46618f' : '#255387';
	if (hp >= 5) return isNight ? '#286e68' : '#136f75';
	return isNight ? '#2c7553' : '#1f6e4a';
}

export class RicochetCanvasRenderer {
	public readonly canvas: HTMLCanvasElement;
	private readonly ctx: CanvasRenderingContext2D;
	private readonly viewport: ReturnType<typeof observeCanvasViewport>;
	private isNight = true;
	private shakeTime = 0;
	private shakeAmp = 0;
	private pulseTime = 0;
	private cachedBounds: DOMRect | null = null;

	constructor(wrap: HTMLElement, onRuntimeError?: RuntimeFailureHandler) {
		this.canvas = document.createElement('canvas');
		this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
		wrap.appendChild(this.canvas);
		const ctx = this.canvas.getContext('2d');
		if (!ctx) throw new Error('Canvas 2D context unavailable');
		this.ctx = ctx;
		this.viewport = observeCanvasViewport(
			this.canvas,
			this.ctx,
			VIEWPORT_OPTIONS,
			() => {
				this.cachedBounds = this.canvas.getBoundingClientRect();
			},
			onRuntimeError
		);
		this.cachedBounds = this.canvas.getBoundingClientRect();
	}

	public setNight(isNight: boolean): void {
		this.isNight = isNight;
	}

	public triggerShake(amp: number, durationSec = 0.14): void {
		this.shakeAmp = Math.max(this.shakeAmp, amp);
		this.shakeTime = Math.max(this.shakeTime, durationSec);
	}

	public clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
		const rect = this.cachedBounds ?? this.canvas.getBoundingClientRect();
		return mapClientToLogical(clientX, clientY, rect, this.viewport.metrics, VIEWPORT_OPTIONS);
	}

	public refreshBounds(): void {
		this.cachedBounds = this.canvas.getBoundingClientRect();
		this.viewport.refresh();
	}

	public render(sim: RicochetSimulation, dt: number, shakeEnabled: boolean): void {
		this.pulseTime += dt;
		let sx = 0;
		let sy = 0;
		if (this.shakeTime > 0) {
			this.shakeTime = Math.max(0, this.shakeTime - dt);
			if (shakeEnabled) {
				const falloff = this.shakeTime * 7;
				sx = Math.sin(this.shakeTime * 80) * this.shakeAmp * falloff;
				sy = Math.cos(this.shakeTime * 95) * this.shakeAmp * falloff * 0.7;
			}
			if (this.shakeTime === 0) this.shakeAmp = 0;
		}

		const ctx = this.ctx;
		const pal = this.isNight ? NIGHT_PALETTE : DAY_PALETTE;
		beginViewportFrame(ctx, this.viewport.metrics, sx, sy);

		// Chamber surface & faint architectural grid
		ctx.fillStyle = pal.chamber;
		ctx.fillRect(0, CHAMBER_PAD_TOP, CHAMBER_WIDTH, LAUNCH_Y + 6 - CHAMBER_PAD_TOP);

		ctx.strokeStyle = pal.gridLine;
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let c = 1; c < GRID_COLS; c += 1) {
			const gx = c * CELL_W;
			ctx.moveTo(gx, CHAMBER_PAD_TOP);
			ctx.lineTo(gx, LAUNCH_Y + 6);
		}
		for (let r = 1; r <= DANGER_ROW + 1; r += 1) {
			const gy = CHAMBER_PAD_TOP + r * CELL_H;
			ctx.moveTo(0, gy);
			ctx.lineTo(CHAMBER_WIDTH, gy);
		}
		ctx.stroke();

		// Danger line (row 7 threshold)
		const dangerY = CHAMBER_PAD_TOP + (DANGER_ROW + 1) * CELL_H;
		ctx.strokeStyle = sim.dangerActive
			? `rgba(224,90,85,${(0.45 + 0.4 * Math.sin(this.pulseTime * 8)).toFixed(2)})`
			: pal.gridLine;
		ctx.lineWidth = sim.dangerActive ? 2 : 1;
		ctx.beginPath();
		ctx.moveTo(0, dangerY);
		ctx.lineTo(CHAMBER_WIDTH, dangerY);
		ctx.stroke();

		// Chamber border
		ctx.strokeStyle = pal.frameStroke;
		ctx.lineWidth = 1.5;
		ctx.strokeRect(
			0.75,
			CHAMBER_PAD_TOP + 0.75,
			CHAMBER_WIDTH - 1.5,
			LAUNCH_Y + 6 - CHAMBER_PAD_TOP
		);

		// Laser beam flashes
		for (let i = 0; i < MAX_LASER_FLASHES; i += 1) {
			const lf = sim.laserFlashes[i];
			if (!lf.active) continue;
			ctx.globalAlpha = Math.max(0, lf.life / 0.16);
			ctx.fillStyle = '#e2c275';
			if (lf.isRow) {
				const ly = CHAMBER_PAD_TOP + (lf.index + 0.5) * CELL_H;
				ctx.fillRect(0, ly - 5, CHAMBER_WIDTH, 10);
			} else {
				const lx = (lf.index + 0.5) * CELL_W;
				ctx.fillRect(lx - 5, CHAMBER_PAD_TOP, 10, LAUNCH_Y - CHAMBER_PAD_TOP);
			}
			ctx.globalAlpha = 1;
		}

		// Bricks
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
		for (let i = 0; i < MAX_BRICKS; i += 1) {
			const br = sim.bricks[i];
			if (!br.active) continue;
			const punch = br.scalePunch * 2.2;
			const rx = br.col * CELL_W + BRICK_GAP - punch * 0.5;
			const ry = CHAMBER_PAD_TOP + br.row * CELL_H + BRICK_GAP - punch * 0.5;
			const rw = CELL_W - BRICK_GAP * 2 + punch;
			const rh = CELL_H - BRICK_GAP * 2 + punch;

			ctx.fillStyle = br.hitFlash > 0 ? '#ffffff' : brickColorForHp(br.hp, br.kind, this.isNight);
			ctx.beginPath();
			ctx.roundRect(rx, ry, rw, rh, 6);
			ctx.fill();

			if (br.kind === 'armored' && br.hitFlash <= 0) {
				ctx.strokeStyle = 'rgba(255,255,255,0.45)';
				ctx.lineWidth = 1.5;
				ctx.stroke();
			} else if (br.kind === 'bomb' && br.hitFlash <= 0) {
				ctx.strokeStyle = 'rgba(246,213,142,0.85)';
				ctx.lineWidth = 1.5;
				ctx.stroke();
			}

			ctx.fillStyle = br.hitFlash > 0 ? '#141413' : '#ffffff';
			ctx.fillText(
				br.kind === 'bomb' ? `✦ ${br.hp}` : `${br.hp}`,
				rx + rw * 0.5,
				ry + rh * 0.5 + 0.5
			);
		}

		// Pickups (+1 Ball, Laser Row/Col, Scatter)
		const orbPulse = 1 + Math.sin(this.pulseTime * 5) * 0.1;
		ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
		for (let i = 0; i < MAX_PICKUPS; i += 1) {
			const p = sim.pickups[i];
			if (!p.active) continue;
			const px = (p.col + 0.5) * CELL_W;
			const py = CHAMBER_PAD_TOP + (p.row + 0.5) * CELL_H;
			ctx.lineWidth = 2;
			if (p.kind === 'plus_ball') {
				ctx.strokeStyle = pal.launcher;
				ctx.beginPath();
				ctx.arc(px, py, 12 * orbPulse, 0, Math.PI * 2);
				ctx.stroke();
				ctx.fillStyle = pal.launcher;
				ctx.fillText('+1', px, py + 0.5);
			} else if (p.kind === 'laser_row' || p.kind === 'laser_col') {
				ctx.strokeStyle = pal.aim;
				ctx.beginPath();
				ctx.arc(px, py, 12, 0, Math.PI * 2);
				ctx.stroke();
				ctx.fillStyle = pal.aim;
				ctx.fillText(p.kind === 'laser_row' ? '↔' : '↕', px, py + 0.5);
			} else {
				ctx.strokeStyle = '#7caae0';
				ctx.beginPath();
				ctx.arc(px, py, 12, 0, Math.PI * 2);
				ctx.stroke();
				ctx.fillStyle = '#7caae0';
				ctx.fillText('◆', px, py + 0.5);
			}
		}

		// Aim preview (1-bounce wall + first brick)
		if (sim.phase === 'aiming' && sim.aimPreview?.valid) {
			const a = sim.aimPreview;
			ctx.strokeStyle = pal.aim;
			ctx.lineWidth = 2;
			ctx.setLineDash([5, 7]);
			ctx.beginPath();
			ctx.moveTo(a.startX, a.startY);
			ctx.lineTo(a.midX, a.midY);
			if (a.bounced) ctx.lineTo(a.endX, a.endY);
			ctx.stroke();
			ctx.setLineDash([]);
			ctx.fillStyle = pal.aim;
			ctx.beginPath();
			ctx.arc(a.midX, a.midY, 4, 0, Math.PI * 2);
			ctx.fill();
		}

		// Next-turn landing marker
		if (sim.nextLaunchX !== null) {
			ctx.strokeStyle = pal.landingRing;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.arc(sim.nextLaunchX, LAUNCH_Y, 9, 0, Math.PI * 2);
			ctx.stroke();
		}

		// Active launcher
		ctx.fillStyle = pal.launcher;
		ctx.beginPath();
		ctx.arc(sim.launchX, LAUNCH_Y, 8.5, 0, Math.PI * 2);
		ctx.fill();

		// Balls + short tapered trails
		ctx.strokeStyle = pal.ballTrail;
		ctx.lineWidth = BALL_RADIUS * 1.1;
		ctx.lineCap = 'round';
		ctx.beginPath();
		for (let i = 0; i < MAX_BALLS; i += 1) {
			const b = sim.balls[i];
			if (!b.active) continue;
			ctx.moveTo(b.prevX, b.prevY);
			ctx.lineTo(b.x, b.y);
		}
		ctx.stroke();

		ctx.fillStyle = pal.ball;
		ctx.beginPath();
		for (let i = 0; i < MAX_BALLS; i += 1) {
			const b = sim.balls[i];
			if (!b.active) continue;
			ctx.moveTo(b.x + BALL_RADIUS, b.y);
			ctx.arc(b.x, b.y, BALL_RADIUS, 0, Math.PI * 2);
		}
		ctx.fill();

		// Pooled shatter particles
		for (let i = 0; i < MAX_PARTICLES; i += 1) {
			const p = sim.particles[i];
			if (!p.active) continue;
			ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
			ctx.fillStyle = p.colorHex;
			ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
		}
		ctx.globalAlpha = 1;

		// Popups
		ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
		for (let i = 0; i < MAX_POPUPS; i += 1) {
			const pop = sim.popups[i];
			if (!pop.active) continue;
			ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
			ctx.fillStyle = pop.colorHex;
			ctx.fillText(pop.text, pop.x, pop.y);
		}
		ctx.globalAlpha = 1;
	}

	public dispose(): void {
		this.viewport.dispose();
		this.canvas.remove();
	}
}
