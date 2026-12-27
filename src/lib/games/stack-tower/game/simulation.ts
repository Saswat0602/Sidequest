import {
	BASE_GLIDE_SPEED,
	BASE_SLAB_SIZE,
	DANGER_WIDTH_RATIO,
	DEBRIS_FADE_RATE,
	DEBRIS_GRAVITY,
	FEVER_STREAK,
	MAX_DEBRIS,
	MAX_GLIDE_SPEED,
	NORMAL_DROP_POINTS,
	PERFECT_BASE_POINTS,
	PERFECT_COMBO_MULT_CAP,
	PERFECT_EPSILON,
	REGROW_AMOUNT,
	REGROW_STREAK,
	RUSH_DURATION_SEC,
	SLAB_THICKNESS,
	SPEED_STEP_PER_LEVEL,
	SWING_BOUND
} from '#lib/games/stack-tower/game/constants.js';
import { sampleStackColor } from '#lib/games/stack-tower/game/palettes.js';
import type {
	DebrisSlab,
	DropEvent,
	GlideAxis,
	MovingSlab,
	PlacedSlab,
	StackPaletteId,
	StackTowerMode,
	StackTowerPhase,
	StackTowerSnapshot
} from '#lib/games/stack-tower/game/types.js';

function createEmptyDebris(): DebrisSlab {
	return {
		active: false,
		x: 0,
		y: 0,
		z: 0,
		w: 1,
		d: 1,
		vx: 0,
		vy: 0,
		vz: 0,
		rx: 0,
		ry: 0,
		rz: 0,
		vrx: 0,
		vrz: 0,
		alpha: 0,
		colorHex: 0xffffff
	};
}

/**
 * Pure deterministic Stack Tower 3D simulation (zero DOM, zero Three.js, zero Svelte).
 * Pre-allocates its debris pool and event scratch object to keep hot paths GC-free.
 */
export class StackTowerSimulation {
	public phase: StackTowerPhase = 'title';
	public mode: StackTowerMode = 'classic';
	public paletteId: StackPaletteId = 'dawn';

	public readonly stack: PlacedSlab[] = [];
	public readonly debrisPool: DebrisSlab[] = Array.from({ length: MAX_DEBRIS }, createEmptyDebris);
	private debrisCursor = 0;

	public current: MovingSlab = {
		x: -SWING_BOUND,
		z: 0,
		w: BASE_SLAB_SIZE,
		d: BASE_SLAB_SIZE,
		level: 1,
		axis: 'x',
		dir: 1,
		speed: BASE_GLIDE_SPEED,
		colorHex: sampleStackColor('dawn', 1)
	};

	public height = 0;
	public score = 0;
	public combo = 0;
	public maxCombo = 0;
	public perfectCount = 0;
	public rushTimeLeftSec = RUSH_DURATION_SEC;
	public rushExpired = false;
	public feverActive = false;
	public bestTargetHeight = 0;
	public passedBest = false;
	private dangerWarned = false;

	constructor() {
		this.reset('classic', 'dawn', 0, 'title');
	}

	public setPalette(paletteId: StackPaletteId): void {
		this.paletteId = paletteId;
		this.current.colorHex = sampleStackColor(paletteId, this.current.level);
		for (let i = 0; i < this.stack.length; i += 1) {
			this.stack[i].colorHex = sampleStackColor(paletteId, this.stack[i].level);
		}
	}

	public reset(
		mode: StackTowerMode,
		paletteId: StackPaletteId,
		bestTargetHeight: number,
		nextPhase: StackTowerPhase = 'playing'
	): void {
		this.mode = mode;
		this.paletteId = paletteId;
		this.phase = nextPhase;
		this.bestTargetHeight = Math.max(0, Math.floor(bestTargetHeight));
		this.passedBest = false;
		this.dangerWarned = false;
		this.height = 0;
		this.score = 0;
		this.combo = 0;
		this.maxCombo = 0;
		this.perfectCount = 0;
		this.feverActive = false;
		this.rushTimeLeftSec = RUSH_DURATION_SEC;
		this.rushExpired = false;

		this.stack.length = 0;
		this.stack.push({
			x: 0,
			z: 0,
			w: BASE_SLAB_SIZE,
			d: BASE_SLAB_SIZE,
			level: 0,
			colorHex: sampleStackColor(paletteId, 0),
			perfect: false
		});

		for (let i = 0; i < MAX_DEBRIS; i += 1) {
			this.debrisPool[i].active = false;
			this.debrisPool[i].alpha = 0;
		}
		this.debrisCursor = 0;

		this.spawnNextSlab(0, 0, BASE_SLAB_SIZE, BASE_SLAB_SIZE, 'x', 1);
	}

	private spawnNextSlab(
		prevX: number,
		prevZ: number,
		w: number,
		d: number,
		axis: GlideAxis,
		level: number
	): void {
		const startNeg = level % 2 === 1;
		const spawnPos = startNeg ? -SWING_BOUND : SWING_BOUND;
		this.current = {
			x: axis === 'x' ? spawnPos : prevX,
			z: axis === 'z' ? spawnPos : prevZ,
			w,
			d,
			level,
			axis,
			dir: startNeg ? 1 : -1,
			speed: Math.min(MAX_GLIDE_SPEED, BASE_GLIDE_SPEED + (level - 1) * SPEED_STEP_PER_LEVEL),
			colorHex: sampleStackColor(this.paletteId, level)
		};
	}

	private spawnDebris(
		x: number,
		level: number,
		z: number,
		w: number,
		d: number,
		vx: number,
		vz: number,
		vrx: number,
		vrz: number,
		colorHex: number
	): void {
		const slot = this.debrisPool[this.debrisCursor];
		this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;
		slot.active = true;
		slot.x = x;
		slot.y = level * SLAB_THICKNESS;
		slot.z = z;
		slot.w = w;
		slot.d = d;
		slot.vx = vx;
		slot.vy = 0.6;
		slot.vz = vz;
		slot.rx = 0;
		slot.ry = 0;
		slot.rz = 0;
		slot.vrx = vrx;
		slot.vrz = vrz;
		slot.alpha = 1;
		slot.colorHex = colorHex;
	}

	public step(dt: number): boolean {
		let rushJustExpired = false;
		// Always animate tumbling debris even during Game Over reveal.
		for (let i = 0; i < MAX_DEBRIS; i += 1) {
			const d = this.debrisPool[i];
			if (!d.active) continue;
			d.vy -= DEBRIS_GRAVITY * dt;
			d.x += d.vx * dt;
			d.y += d.vy * dt;
			d.z += d.vz * dt;
			d.rx += d.vrx * dt;
			d.rz += d.vrz * dt;
			d.alpha -= DEBRIS_FADE_RATE * dt;
			if (d.alpha <= 0) {
				d.active = false;
				d.alpha = 0;
			}
		}

		if (this.phase !== 'playing') return false;

		if (this.mode === 'rush') {
			this.rushTimeLeftSec -= dt;
			if (this.rushTimeLeftSec <= 0) {
				this.rushTimeLeftSec = 0;
				this.rushExpired = true;
				this.phase = 'game_over';
				rushJustExpired = true;
				return rushJustExpired;
			}
		}

		const c = this.current;
		if (c.axis === 'x') {
			c.x += c.dir * c.speed * dt;
			if (c.x >= SWING_BOUND) {
				c.x = SWING_BOUND;
				c.dir = -1;
			} else if (c.x <= -SWING_BOUND) {
				c.x = -SWING_BOUND;
				c.dir = 1;
			}
		} else {
			c.z += c.dir * c.speed * dt;
			if (c.z >= SWING_BOUND) {
				c.z = SWING_BOUND;
				c.dir = -1;
			} else if (c.z <= -SWING_BOUND) {
				c.z = -SWING_BOUND;
				c.dir = 1;
			}
		}
		return rushJustExpired;
	}

	public drop(): DropEvent {
		if (this.phase !== 'playing') {
			return {
				placed: false,
				missed: false,
				perfect: false,
				expanded: false,
				enteredFever: false,
				milestone10: false,
				dangerThin: false,
				passedBest: false,
				level: this.height,
				combo: this.combo,
				delta: 0
			};
		}

		const cur = this.current;
		const prev = this.stack[this.stack.length - 1];
		let newX: number;
		let newZ: number;
		let newW = cur.w;
		let newD = cur.d;
		let perfect = false;
		let expanded = false;
		const delta = cur.axis === 'x' ? cur.x - prev.x : cur.z - prev.z;
		const absDelta = Math.abs(delta);
		const prevSpan = cur.axis === 'x' ? prev.w : prev.d;

		if (absDelta >= prevSpan) {
			this.phase = 'game_over';
			const pushSign = delta >= 0 ? 1 : -1;
			this.spawnDebris(
				cur.x,
				cur.level,
				cur.z,
				cur.w,
				cur.d,
				cur.axis === 'x' ? pushSign * 2.2 : 0,
				cur.axis === 'z' ? pushSign * 2.2 : 0,
				cur.axis === 'z' ? pushSign * 3.1 : 0.4,
				cur.axis === 'x' ? -pushSign * 3.1 : 0.4,
				cur.colorHex
			);
			return {
				placed: false,
				missed: true,
				perfect: false,
				expanded: false,
				enteredFever: false,
				milestone10: false,
				dangerThin: false,
				passedBest: false,
				level: this.height,
				combo: this.combo,
				delta
			};
		}

		if (absDelta <= PERFECT_EPSILON) {
			perfect = true;
			newX = prev.x;
			newZ = prev.z;
			this.combo += 1;
			this.perfectCount += 1;
			if (this.combo > this.maxCombo) this.maxCombo = this.combo;

			// Classic Stack reward: consecutive perfects gently restore slab span.
			if (this.combo >= REGROW_STREAK) {
				if (cur.axis === 'x' && newW < BASE_SLAB_SIZE) {
					const grow = Math.min(REGROW_AMOUNT, BASE_SLAB_SIZE - newW);
					newW += grow;
					expanded = grow > 0.001;
				} else if (cur.axis === 'z' && newD < BASE_SLAB_SIZE) {
					const grow = Math.min(REGROW_AMOUNT, BASE_SLAB_SIZE - newD);
					newD += grow;
					expanded = grow > 0.001;
				}
			}
		} else {
			this.combo = 0;
			this.feverActive = false;
			const sign = delta > 0 ? 1 : -1;
			if (cur.axis === 'x') {
				newW = prev.w - absDelta;
				newX = prev.x + delta * 0.5;
				newZ = prev.z;
				const cutX = prev.x + sign * (prev.w * 0.5 + absDelta * 0.5);
				this.spawnDebris(
					cutX,
					cur.level,
					newZ,
					absDelta,
					newD,
					sign * 1.9,
					0,
					0.25,
					-sign * 2.8,
					cur.colorHex
				);
			} else {
				newD = prev.d - absDelta;
				newZ = prev.z + delta * 0.5;
				newX = prev.x;
				const cutZ = prev.z + sign * (prev.d * 0.5 + absDelta * 0.5);
				this.spawnDebris(
					newX,
					cur.level,
					cutZ,
					newW,
					absDelta,
					0,
					sign * 1.9,
					sign * 2.8,
					0.25,
					cur.colorHex
				);
			}
		}

		this.stack.push({
			x: newX,
			z: newZ,
			w: newW,
			d: newD,
			level: cur.level,
			colorHex: cur.colorHex,
			perfect
		});

		this.height = cur.level;
		this.score += perfect
			? PERFECT_BASE_POINTS * Math.min(this.combo, PERFECT_COMBO_MULT_CAP)
			: NORMAL_DROP_POINTS;

		let enteredFever = false;
		if (this.combo >= FEVER_STREAK && !this.feverActive) {
			this.feverActive = true;
			enteredFever = true;
		}

		const milestone10 = this.height > 0 && this.height % 10 === 0;
		const minRatio = Math.min(newW, newD) / BASE_SLAB_SIZE;
		let dangerThin = false;
		if (minRatio < DANGER_WIDTH_RATIO && !this.dangerWarned) {
			this.dangerWarned = true;
			dangerThin = true;
		} else if (minRatio >= DANGER_WIDTH_RATIO) {
			this.dangerWarned = false;
		}

		let passedBestNow = false;
		if (this.bestTargetHeight > 0 && !this.passedBest && this.height > this.bestTargetHeight) {
			this.passedBest = true;
			passedBestNow = true;
		}

		const nextAxis: GlideAxis = cur.axis === 'x' ? 'z' : 'x';
		this.spawnNextSlab(newX, newZ, newW, newD, nextAxis, cur.level + 1);

		return {
			placed: true,
			missed: false,
			perfect,
			expanded,
			enteredFever,
			milestone10,
			dangerThin,
			passedBest: passedBestNow,
			level: this.height,
			combo: this.combo,
			delta
		};
	}

	public getSnapshot(): StackTowerSnapshot {
		const top = this.stack[this.stack.length - 1];
		return {
			phase: this.phase,
			mode: this.mode,
			height: this.height,
			score: this.score,
			combo: this.combo,
			maxCombo: this.maxCombo,
			perfectCount: this.perfectCount,
			rushTimeLeftSec: this.rushTimeLeftSec,
			feverActive: this.feverActive,
			widthRatio: Math.min(top.w, top.d) / BASE_SLAB_SIZE,
			passedBest: this.passedBest,
			rushExpired: this.rushExpired,
			paletteId: this.paletteId
		};
	}
}
