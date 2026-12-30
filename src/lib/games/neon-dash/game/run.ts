import { FIXED_DT } from '#lib/platform/loop.js';
import { stages, type Obstacle, type Stage, type StageId } from './stages.js';

export const CEILING = 7;
const TOP = CEILING - 1;
const GRAVITY = 85;
const TERMINAL_SPEED = 32;
const GLIDE_THRUST = 34;
const GLIDE_FALL = 28;
const GLIDE_MAX_SPEED = 12.5;
type Effect = 'jump' | 'bounce' | 'flip' | 'coin' | 'crash' | 'clear';

export function evalSawY(o: Obstacle, elapsedSec: number): number {
	const freq = o.freqHz ?? 0;
	if (freq <= 0 || !o.ampY) return o.y;
	return o.y + o.ampY * Math.sin(2 * Math.PI * freq * elapsedSec + (o.phaseOffset ?? 0));
}

/** Sweep the runner's inset rectangle against a stationary rectangle. */
function overlapsSweep(
	x: number,
	y: number,
	dx: number,
	dy: number,
	left: number,
	bottom: number,
	right: number,
	top: number
): boolean {
	const minX = left - 0.92,
		maxX = right - 0.08;
	const minY = bottom - 0.96,
		maxY = top - 0.04;
	if (dx === 0 && (x <= minX || x >= maxX)) return false;
	if (dy === 0 && (y <= minY || y >= maxY)) return false;
	const enterX = dx === 0 ? -Infinity : (minX - x) / dx;
	const exitX = dx === 0 ? Infinity : (maxX - x) / dx;
	const enterY = dy === 0 ? -Infinity : ((dy > 0 ? minY : maxY) - y) / dy;
	const exitY = dy === 0 ? Infinity : ((dy > 0 ? maxY : minY) - y) / dy;
	return Math.max(enterX, enterY, 0) < Math.min(exitX, exitY, 1);
}

const SLOW_MULTIPLIER = 0.8;
const FAST_MULTIPLIER = 1.25;
const TURBO_MULTIPLIER = 1.5;

function isSpeedGate(type: Obstacle['type']): boolean {
	return (
		type === 'speed_slow' ||
		type === 'speed_normal' ||
		type === 'speed_fast' ||
		type === 'speed_turbo'
	);
}

function portalSpeed(stage: Stage, obstacle: Obstacle): number {
	const mult =
		obstacle.type === 'speed_slow'
			? SLOW_MULTIPLIER
			: obstacle.type === 'speed_fast'
				? FAST_MULTIPLIER
				: obstacle.type === 'speed_turbo'
					? TURBO_MULTIPLIER
					: 1;
	return (stage.bpm / 15) * mult;
}

// Full-height gates affect every path on the first tick after the runner's leading edge crosses.
export function stageDurationMs(stage: Stage, percent: number): number {
	const end = (stage.length * percent) / 100;
	let x = 0,
		ticks = 0,
		speed = stage.bpm / 15;
	for (const obstacle of stage.obstacles) {
		if (!isSpeedGate(obstacle.type)) continue;
		const crossing = obstacle.x - 0.92;
		if (crossing >= end) break;
		while (x <= crossing && x < end) {
			x += speed * FIXED_DT;
			ticks++;
		}
		speed = portalSpeed(stage, obstacle);
	}
	while (x < end) {
		x += speed * FIXED_DT;
		ticks++;
	}
	return 1000 * ticks * FIXED_DT;
}

export class DashRun {
	x = 0;
	y = 0;
	vy = 0;
	gravity: 1 | -1 = 1;
	mode: 'cube' | 'glide' = 'cube';
	grounded = true;
	held = false;
	buffer = 0;
	elapsed = 0;
	status: 'running' | 'crashed' | 'cleared' = 'running';
	effect: Effect | null = null;
	tick = 0;
	coinMask = 0;
	readonly inputEvents: number[] = [];
	readonly used: Uint8Array;
	speed: number;

	constructor(
		readonly stage: Stage,
		readonly practice = false
	) {
		this.used = new Uint8Array(stage.obstacles.length);
		this.speed = stage.bpm / 15;
	}

	// A practice retry owns its own consumed gates and never carries held input or a ranked replay.
	checkpoint(): DashRun {
		if (!this.practice || this.status !== 'running')
			throw new Error('Checkpoint requires a live practice run');
		const copy = new DashRun(this.stage, true);
		copy.x = this.x;
		copy.y = this.y;
		copy.vy = this.vy;
		copy.gravity = this.gravity;
		copy.mode = this.mode;
		copy.speed = this.speed;
		copy.grounded = this.grounded;
		copy.elapsed = this.elapsed;
		copy.tick = this.tick;
		copy.coinMask = this.coinMask;
		copy.used.set(this.used);
		return copy;
	}

	get percent(): number {
		return this.status === 'cleared'
			? 100
			: Math.min(99, Math.floor((this.x * 100) / this.stage.length));
	}

	press(): void {
		if (!this.held && !this.practice) {
			this.inputEvents.push(this.tick * 2 + 1);
		}
		this.held = true;
		this.buffer = 0.16;
	}
	release(): void {
		if (this.held && !this.practice) {
			this.inputEvents.push(this.tick * 2);
		}
		this.held = false;
	}

	step(dt: number): void {
		if (this.status !== 'running') return;
		this.effect = null;
		this.elapsed += dt;
		this.buffer = Math.max(0, this.buffer - dt);
		const previousX = this.x;
		const previousY = this.y;
		this.x += this.speed * dt;
		if (this.mode === 'glide') {
			const accel = (this.held ? GLIDE_THRUST : -GLIDE_FALL) * this.gravity;
			this.vy = Math.max(-GLIDE_MAX_SPEED, Math.min(GLIDE_MAX_SPEED, this.vy + accel * dt));
		} else {
			if (this.grounded && (this.held || this.buffer > 0)) this.launch(19.6, 'jump');
			this.vy = Math.max(
				-TERMINAL_SPEED,
				Math.min(TERMINAL_SPEED, this.vy - GRAVITY * this.gravity * dt)
			);
		}
		this.y += this.vy * dt;
		this.grounded = false;
		if (this.y <= 0 || this.y >= TOP) this.landAtBoundary();
		if (this.checkCourse(previousX, previousY)) {
			this.status = 'crashed';
			this.effect = 'crash';
		} else if (this.x >= this.stage.length) {
			this.status = 'cleared';
			this.effect = 'clear';
		}
		this.tick += 1;
	}

	private launch(speed: number, effect: 'jump' | 'bounce'): void {
		this.vy = speed * this.gravity;
		this.grounded = false;
		this.buffer = 0;
		this.effect = effect;
	}

	private landAtBoundary(): void {
		this.y = this.y <= 0 ? 0 : TOP;
		this.vy = 0;
		this.grounded = this.y === (this.gravity === 1 ? 0 : TOP);
	}

	private checkCourse(previousX: number, previousY: number): boolean {
		const dx = this.x - previousX;
		const obstacles = this.stage.obstacles;
		for (let i = 0; i < obstacles.length; i++) {
			const o = obstacles[i];
			const width = o.w ?? 1;
			if (o.x > this.x + 2 || o.x + width < previousX - 1.25) continue;
			if (o.type === 'coin') {
				if (!this.used[i] && Math.hypot(this.x - o.x, this.y - o.y) < 1.15) {
					this.used[i] = 1;
					const bit = o.coinIndex ?? 0;
					this.coinMask |= 1 << bit;
					this.effect = 'coin';
				}
				continue;
			}
			if (o.type === 'saw') {
				const sy = evalSawY(o, this.tick * FIXED_DT);
				const radius = o.radius ?? 0.58;
				if (Math.hypot(this.x + 0.5 - (o.x + 0.5), this.y + 0.5 - (sy + 0.5)) < radius + 0.34) {
					return true;
				}
				continue;
			}
			if (o.type === 'ring' || o.type === 'ring_flip') {
				if (
					!this.used[i] &&
					(this.held || this.buffer > 0) &&
					Math.hypot(this.x - o.x, this.y - o.y) < 1.25
				) {
					this.used[i] = 1;
					if (o.type === 'ring_flip') {
						this.flipGravity(5.5);
						this.buffer = 0;
					} else {
						this.launch(19.9, 'bounce');
					}
				}
				continue;
			}
			const bottom = o.y + (o.type === 'spike' ? 0.05 : o.type === 'spike_down' ? 0.44 : 0);
			const height =
				o.h ?? (o.type === 'block' ? 1 : o.type === 'pad' || o.type === 'pad_flip' ? 0.45 : 2.6);
			const spike = o.type === 'spike' || o.type === 'spike_down';
			const left = o.x + (spike ? 0.3 : 0);
			const right = o.x + (spike ? 0.7 : width);
			const top = bottom + (spike ? 0.51 : height);
			if (!overlapsSweep(previousX, previousY, dx, this.y - previousY, left, bottom, right, top))
				continue;
			if (spike) return true;
			if (o.type === 'block') {
				if (!this.hitBlock(previousY, bottom, top)) return true;
			} else if (!this.used[i]) {
				this.used[i] = 1;
				this.activate(o);
			}
		}
		return false;
	}

	private hitBlock(previousY: number, bottom: number, top: number): boolean {
		if (previousY >= top - 0.28 && this.vy <= 0) {
			this.y = top;
			this.grounded = this.gravity === 1;
		} else if (previousY + 1 <= bottom + 0.28 && this.vy >= 0) {
			this.y = bottom - 1;
			this.grounded = this.gravity === -1;
		} else {
			return false;
		}
		this.vy = 0;
		return true;
	}

	private flipGravity(impulse: number): void {
		const next: 1 | -1 = this.gravity === 1 ? -1 : 1;
		this.gravity = next;
		this.vy = -impulse * next;
		this.grounded = false;
		this.effect = 'flip';
	}

	private activate(obstacle: Obstacle): void {
		if (isSpeedGate(obstacle.type)) {
			this.speed = portalSpeed(this.stage, obstacle);
			return;
		}
		if (obstacle.type === 'pad') {
			this.launch(25, 'bounce');
			return;
		}
		if (obstacle.type === 'pad_flip') {
			this.flipGravity(6.5);
			return;
		}
		if (obstacle.type === 'portal_glide') {
			if (this.mode !== 'glide') {
				this.mode = 'glide';
				this.vy = Math.max(-9, Math.min(9, this.vy));
				this.effect = 'flip';
			}
			return;
		}
		if (obstacle.type === 'portal_cube') {
			if (this.mode !== 'cube') {
				this.mode = 'cube';
				this.effect = 'flip';
			}
			return;
		}
		const next = obstacle.type === 'portal_up' ? -1 : 1;
		if (next === this.gravity) return;
		this.gravity = next;
		this.vy = -4.5 * next;
		this.grounded = false;
		this.effect = 'flip';
	}
}

export interface DashReplayResult {
	readonly status: 'running' | 'crashed' | 'cleared';
	readonly percent: number;
	readonly tick: number;
}

export const MAX_REPLAY_EVENTS = 2000;

/**
 * Deterministically simulates encoded `[tick*2+1=press, tick*2=release]` input events on a stage.
 * Returns null if the event stream is malformed or exceeds safe bounds.
 */
export function replayDashRun(
	stageId: StageId,
	inputEvents: readonly number[]
): DashReplayResult | null {
	const stage = stages.find((s) => s.id === stageId);
	if (!stage || inputEvents.length > MAX_REPLAY_EVENTS) return null;

	const sim = new DashRun(stage);
	const maxTicks = Math.ceil(stage.length / sim.speed / FIXED_DT) + 120;
	let prevTick = -1;
	for (const ev of inputEvents) {
		if (!Number.isInteger(ev) || ev < 0) return null;
		const evTick = Math.floor(ev / 2);
		if (evTick < prevTick || evTick > maxTicks) return null;
		prevTick = evTick;
	}

	let cursor = 0;
	while (sim.tick < maxTicks && sim.status === 'running') {
		while (cursor < inputEvents.length) {
			const ev = inputEvents[cursor];
			if (Math.floor(ev / 2) > sim.tick) break;
			if ((ev & 1) === 1) sim.press();
			else sim.release();
			cursor += 1;
		}
		sim.step(FIXED_DT);
	}

	if (cursor !== inputEvents.length) return null;
	return { status: sim.status, percent: sim.percent, tick: sim.tick };
}
