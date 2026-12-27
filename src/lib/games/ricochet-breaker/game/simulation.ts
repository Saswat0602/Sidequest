import {
	BALL_EMIT_INTERVAL_SEC,
	BALL_RADIUS,
	BALL_SPEED,
	BREACH_ROW,
	CELL_H,
	CELL_W,
	CHAMBER_PAD_TOP,
	CHAMBER_WIDTH,
	DANGER_ROW,
	LAUNCH_Y,
	MAX_BALLS,
	MAX_BRICKS,
	MAX_LASER_FLASHES,
	MAX_PARTICLES,
	MAX_PICKUPS,
	MAX_POPUPS,
	STARTING_BALLS,
	getCellCenter
} from '#lib/games/ricochet-breaker/game/constants.js';
import {
	applyHorizontalStallGuard,
	clampLaunchX,
	computeAimRay,
	resolveBallBrickCollision
} from '#lib/games/ricochet-breaker/game/collision.js';
import { generateDescentRow } from '#lib/games/ricochet-breaker/game/row-generator.js';
import type {
	AimRayResult,
	Ball,
	Brick,
	FloatingPopup,
	LaserFlash,
	Particle,
	Pickup,
	RicochetEvents,
	RicochetPhase,
	RicochetSnapshot
} from '#lib/games/ricochet-breaker/game/types.js';

function emptyEvents(): RicochetEvents {
	return {
		volleyLaunched: false,
		ballEmitted: false,
		wallBounce: false,
		brickHit: false,
		armorHit: false,
		brickBreak: false,
		plusBallPicked: false,
		laserTriggered: false,
		bombTriggered: false,
		scatterTriggered: false,
		comboSurge: false,
		allClear: false,
		rowDescended: false,
		dangerEntered: false,
		gameOver: false
	};
}

function clearEvents(ev: RicochetEvents): void {
	ev.volleyLaunched = false;
	ev.ballEmitted = false;
	ev.wallBounce = false;
	ev.brickHit = false;
	ev.armorHit = false;
	ev.brickBreak = false;
	ev.plusBallPicked = false;
	ev.laserTriggered = false;
	ev.bombTriggered = false;
	ev.scatterTriggered = false;
	ev.comboSurge = false;
	ev.allClear = false;
	ev.rowDescended = false;
	ev.dangerEntered = false;
	ev.gameOver = false;
}

/**
 * Pure zero-GC Ricochet Breaker simulation (zero DOM, zero Canvas, zero Svelte).
 * All entities live inside fixed pre-allocated pools mutated in place.
 */
export class RicochetSimulation {
	public phase: RicochetPhase = 'title';
	public turn = 1;
	public score = 0;
	public ballCount = STARTING_BALLS;
	public maxBalls = STARTING_BALLS;
	public bricksBroken = 0;
	public turnCombo = 0;
	public fastForward = false;
	public dangerActive = false;

	public launchX = CHAMBER_WIDTH * 0.5;
	public nextLaunchX: number | null = null;
	public aimPreview: AimRayResult | null = null;
	private fireAngleRad = -Math.PI * 0.5;
	private pendingEmit = 0;
	private emitTimer = 0;
	private surge20Fired = false;
	private surge50Fired = false;

	public readonly balls: Ball[] = Array.from({ length: MAX_BALLS }, () => ({
		active: false,
		x: 0,
		y: 0,
		prevX: 0,
		prevY: 0,
		vx: 0,
		vy: 0,
		wallBounces: 0,
		recalling: false,
		scatterCooldown: 0
	}));

	public readonly bricks: Brick[] = Array.from({ length: MAX_BRICKS }, () => ({
		active: false,
		col: 0,
		row: 0,
		hp: 0,
		maxHp: 0,
		kind: 'normal',
		hitFlash: 0,
		scalePunch: 0
	}));

	public readonly pickups: Pickup[] = Array.from({ length: MAX_PICKUPS }, () => ({
		active: false,
		col: 0,
		row: 0,
		kind: 'plus_ball',
		triggeredThisTurn: false
	}));

	public readonly particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
		active: false,
		x: 0,
		y: 0,
		vx: 0,
		vy: 0,
		size: 3,
		life: 0,
		maxLife: 0.4,
		colorHex: '#62b38a'
	}));
	private particleCursor = 0;

	public readonly popups: FloatingPopup[] = Array.from({ length: MAX_POPUPS }, () => ({
		active: false,
		x: 0,
		y: 0,
		vy: -36,
		text: '',
		life: 0,
		maxLife: 0.7,
		colorHex: '#ffffff'
	}));
	private popupCursor = 0;

	public readonly laserFlashes: LaserFlash[] = Array.from({ length: MAX_LASER_FLASHES }, () => ({
		active: false,
		isRow: true,
		index: 0,
		life: 0
	}));
	private laserCursor = 0;

	public readonly events: RicochetEvents = emptyEvents();
	private readonly rng: () => number;

	constructor(rng: () => number = Math.random) {
		this.rng = rng;
		this.reset('title');
	}

	public reset(nextPhase: RicochetPhase = 'aiming'): void {
		this.phase = nextPhase;
		this.turn = 1;
		this.score = 0;
		this.ballCount = STARTING_BALLS;
		this.maxBalls = STARTING_BALLS;
		this.bricksBroken = 0;
		this.turnCombo = 0;
		this.fastForward = false;
		this.dangerActive = false;
		this.launchX = CHAMBER_WIDTH * 0.5;
		this.nextLaunchX = null;
		this.aimPreview = null;
		this.pendingEmit = 0;
		this.emitTimer = 0;
		this.surge20Fired = false;
		this.surge50Fired = false;
		clearEvents(this.events);

		for (let i = 0; i < MAX_BALLS; i += 1) this.balls[i].active = false;
		for (let i = 0; i < MAX_BRICKS; i += 1) this.bricks[i].active = false;
		for (let i = 0; i < MAX_PICKUPS; i += 1) this.pickups[i].active = false;
		for (let i = 0; i < MAX_PARTICLES; i += 1) this.particles[i].active = false;
		for (let i = 0; i < MAX_POPUPS; i += 1) this.popups[i].active = false;
		for (let i = 0; i < MAX_LASER_FLASHES; i += 1) this.laserFlashes[i].active = false;

		this.descendAndSpawnRow(false);
		this.descendAndSpawnRow(false);
	}

	private acquireBrick(): Brick | null {
		for (let i = 0; i < MAX_BRICKS; i += 1) {
			if (!this.bricks[i].active) return this.bricks[i];
		}
		return null;
	}

	private acquirePickup(): Pickup | null {
		for (let i = 0; i < MAX_PICKUPS; i += 1) {
			if (!this.pickups[i].active) return this.pickups[i];
		}
		return null;
	}

	private acquireBall(): Ball | null {
		for (let i = 0; i < MAX_BALLS; i += 1) {
			if (!this.balls[i].active) return this.balls[i];
		}
		return null;
	}

	private emitParticles(x: number, y: number, colorHex: string, count: number): void {
		for (let i = 0; i < count; i += 1) {
			const p = this.particles[this.particleCursor];
			this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
			const ang = this.rng() * Math.PI * 2;
			const spd = 65 + this.rng() * 190;
			p.active = true;
			p.x = x;
			p.y = y;
			p.vx = Math.cos(ang) * spd;
			p.vy = Math.sin(ang) * spd - 30;
			p.size = 2.5 + this.rng() * 3.5;
			p.life = 0.36 + this.rng() * 0.25;
			p.maxLife = p.life;
			p.colorHex = colorHex;
		}
	}

	private emitPopup(x: number, y: number, text: string, colorHex: string): void {
		const pop = this.popups[this.popupCursor];
		this.popupCursor = (this.popupCursor + 1) % MAX_POPUPS;
		pop.active = true;
		pop.x = x;
		pop.y = y;
		pop.vy = -42;
		pop.text = text;
		pop.life = 0.72;
		pop.maxLife = 0.72;
		pop.colorHex = colorHex;
	}

	private emitLaserFlash(isRow: boolean, index: number): void {
		const lf = this.laserFlashes[this.laserCursor];
		this.laserCursor = (this.laserCursor + 1) % MAX_LASER_FLASHES;
		lf.active = true;
		lf.isRow = isRow;
		lf.index = index;
		lf.life = 0.16;
	}

	public updateAim(targetX: number, targetY: number): AimRayResult {
		const ray = computeAimRay(this.launchX, targetX, targetY, this.bricks);
		this.aimPreview = ray.valid ? ray : null;
		return ray;
	}

	public clearAim(): void {
		this.aimPreview = null;
	}

	public launchVolley(targetX: number, targetY: number): boolean {
		if (this.phase !== 'aiming') return false;
		const ray = computeAimRay(this.launchX, targetX, targetY, this.bricks);
		this.aimPreview = null;
		if (!ray.valid) return false;

		this.fireAngleRad = ray.angleRad;
		this.phase = 'firing';
		this.pendingEmit = this.ballCount;
		this.emitTimer = 0;
		this.nextLaunchX = null;
		this.turnCombo = 0;
		this.fastForward = false;
		this.surge20Fired = false;
		this.surge50Fired = false;
		for (let i = 0; i < MAX_PICKUPS; i += 1) {
			this.pickups[i].triggeredThisTurn = false;
		}
		this.events.volleyLaunched = true;
		return true;
	}

	public toggleFastForward(): boolean {
		if (this.phase !== 'firing') return this.fastForward;
		this.fastForward = !this.fastForward;
		return this.fastForward;
	}

	public recallBalls(): void {
		if (this.phase !== 'firing') return;
		this.pendingEmit = 0;
		this.phase = 'recalling';
		const targetX = this.nextLaunchX ?? this.launchX;
		let anyActive = false;
		for (let i = 0; i < MAX_BALLS; i += 1) {
			const b = this.balls[i];
			if (!b.active) continue;
			anyActive = true;
			b.recalling = true;
			const dx = targetX - b.x;
			const dy = LAUNCH_Y - b.y;
			const len = Math.hypot(dx, dy) || 1;
			b.vx = (dx / len) * 980;
			b.vy = (dy / len) * 980;
		}
		if (!anyActive) {
			this.finishTurn();
		}
	}

	private damageBrick(brick: Brick, amount: number, allowChain: boolean): void {
		if (!brick.active || brick.hp <= 0) return;
		brick.hp -= amount;
		brick.hitFlash = 0.08;
		brick.scalePunch = 1.0;
		this.score += amount * (brick.kind === 'armored' ? 2 : 1);
		this.turnCombo += 1;

		if (this.turnCombo === 20 && !this.surge20Fired) {
			this.surge20Fired = true;
			this.events.comboSurge = true;
		} else if (this.turnCombo === 50 && !this.surge50Fired) {
			this.surge50Fired = true;
			this.events.comboSurge = true;
		}

		if (brick.kind === 'armored') this.events.armorHit = true;
		else this.events.brickHit = true;

		if (brick.hp <= 0) {
			brick.active = false;
			this.bricksBroken += 1;
			this.events.brickBreak = true;
			const c = getCellCenter(brick.col, brick.row);
			this.emitParticles(
				c.x,
				c.y,
				brick.kind === 'bomb' ? '#db8c5a' : brick.kind === 'armored' ? '#94adc2' : '#62b38a',
				10
			);
			if (brick.kind === 'bomb' && allowChain) {
				this.events.bombTriggered = true;
				this.emitPopup(c.x, c.y, 'BOOM', '#db8c5a');
				const blastDmg = Math.max(2, Math.ceil(this.turn * 1.5));
				for (let i = 0; i < MAX_BRICKS; i += 1) {
					const other = this.bricks[i];
					if (!other.active) continue;
					if (Math.abs(other.col - brick.col) <= 1 && Math.abs(other.row - brick.row) <= 1) {
						this.damageBrick(other, blastDmg, false);
					}
				}
			}
		}
	}

	private triggerLaser(isRow: boolean, index: number): void {
		this.events.laserTriggered = true;
		this.emitLaserFlash(isRow, index);
		const dmg = Math.max(1, Math.ceil(this.turn * 0.45));
		for (let i = 0; i < MAX_BRICKS; i += 1) {
			const b = this.bricks[i];
			if (!b.active) continue;
			if ((isRow && b.row === index) || (!isRow && b.col === index)) {
				this.damageBrick(b, dmg, true);
			}
		}
	}

	private descendAndSpawnRow(emitSoundEvent: boolean): void {
		let maxRow = -1;
		for (let i = 0; i < MAX_BRICKS; i += 1) {
			const b = this.bricks[i];
			if (!b.active) continue;
			b.row += 1;
			if (b.row > maxRow) maxRow = b.row;
		}
		for (let i = 0; i < MAX_PICKUPS; i += 1) {
			const p = this.pickups[i];
			if (!p.active) continue;
			p.row += 1;
			if (p.row >= BREACH_ROW || (p.triggeredThisTurn && p.kind !== 'plus_ball')) {
				p.active = false;
			}
		}

		const nextRow = generateDescentRow(this.turn, this.rng);
		for (let i = 0; i < nextRow.bricks.length; i += 1) {
			const spec = nextRow.bricks[i];
			const slot = this.acquireBrick();
			if (!slot) break;
			slot.active = true;
			slot.col = spec.col;
			slot.row = 0;
			slot.hp = spec.hp;
			slot.maxHp = spec.hp;
			slot.kind = spec.kind;
			slot.hitFlash = 0;
			slot.scalePunch = 0;
		}
		for (let i = 0; i < nextRow.pickups.length; i += 1) {
			const spec = nextRow.pickups[i];
			const slot = this.acquirePickup();
			if (!slot) break;
			slot.active = true;
			slot.col = spec.col;
			slot.row = 0;
			slot.kind = spec.kind;
			slot.triggeredThisTurn = false;
		}

		if (emitSoundEvent) this.events.rowDescended = true;
		const wasDanger = this.dangerActive;
		this.dangerActive = maxRow >= DANGER_ROW;
		if (this.dangerActive && !wasDanger) this.events.dangerEntered = true;
		if (maxRow >= BREACH_ROW) {
			this.phase = 'game_over';
			this.events.gameOver = true;
		}
	}

	private hasAnyBricks(): boolean {
		for (let i = 0; i < MAX_BRICKS; i += 1) {
			if (this.bricks[i].active) return true;
		}
		return false;
	}

	private finishTurn(): void {
		if (this.nextLaunchX !== null) {
			this.launchX = clampLaunchX(this.nextLaunchX);
			this.nextLaunchX = null;
		}
		// Clean up triggered single-turn laser/scatter orbs
		for (let i = 0; i < MAX_PICKUPS; i += 1) {
			if (this.pickups[i].active && this.pickups[i].triggeredThisTurn) {
				this.pickups[i].active = false;
			}
		}

		if (!this.hasAnyBricks()) {
			const bonus = this.turn * 50;
			this.score += bonus;
			this.events.allClear = true;
			this.emitPopup(CHAMBER_WIDTH * 0.5, CHAMBER_PAD_TOP + 120, `ALL CLEAR +${bonus}`, '#e2c275');
		}

		this.turn += 1;
		this.fastForward = false;
		this.phase = 'aiming';
		this.descendAndSpawnRow(true);
	}

	public step(dt: number): RicochetEvents {
		clearEvents(this.events);

		// Animate flashes, particles & popups even on title/game_over
		for (let i = 0; i < MAX_BRICKS; i += 1) {
			const b = this.bricks[i];
			if (!b.active) continue;
			if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
			if (b.scalePunch > 0) b.scalePunch = Math.max(0, b.scalePunch - dt * 6.5);
		}
		for (let i = 0; i < MAX_PARTICLES; i += 1) {
			const p = this.particles[i];
			if (!p.active) continue;
			p.life -= dt;
			if (p.life <= 0) {
				p.active = false;
				continue;
			}
			p.vy += 320 * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
		}
		for (let i = 0; i < MAX_POPUPS; i += 1) {
			const pop = this.popups[i];
			if (!pop.active) continue;
			pop.life -= dt;
			if (pop.life <= 0) {
				pop.active = false;
				continue;
			}
			pop.y += pop.vy * dt;
		}
		for (let i = 0; i < MAX_LASER_FLASHES; i += 1) {
			const lf = this.laserFlashes[i];
			if (!lf.active) continue;
			lf.life -= dt;
			if (lf.life <= 0) lf.active = false;
		}

		if (this.phase !== 'firing' && this.phase !== 'recalling') return this.events;

		const simDt = this.phase === 'firing' && this.fastForward ? dt * 2.0 : dt;

		if (this.phase === 'firing' && this.pendingEmit > 0) {
			this.emitTimer -= simDt;
			if (this.emitTimer <= 0) {
				this.emitTimer = BALL_EMIT_INTERVAL_SEC;
				const slot = this.acquireBall();
				if (slot) {
					slot.active = true;
					slot.x = this.launchX;
					slot.y = LAUNCH_Y;
					slot.prevX = slot.x;
					slot.prevY = slot.y;
					slot.vx = Math.cos(this.fireAngleRad) * BALL_SPEED;
					slot.vy = Math.sin(this.fireAngleRad) * BALL_SPEED;
					slot.wallBounces = 0;
					slot.recalling = false;
					slot.scatterCooldown = 0;
					this.events.ballEmitted = true;
				}
				this.pendingEmit -= 1;
			}
		}

		const subSteps = this.fastForward ? 6 : 4;
		const subDt = simDt / subSteps;
		let activeBalls = 0;

		for (let stepIdx = 0; stepIdx < subSteps; stepIdx += 1) {
			activeBalls = 0;
			for (let i = 0; i < MAX_BALLS; i += 1) {
				const b = this.balls[i];
				if (!b.active) continue;

				if (b.recalling) {
					b.x += b.vx * subDt;
					b.y += b.vy * subDt;
					const targetX = this.nextLaunchX ?? this.launchX;
					if (b.y >= LAUNCH_Y - 6 || Math.hypot(targetX - b.x, LAUNCH_Y - b.y) < 14) {
						b.active = false;
						continue;
					}
					activeBalls += 1;
					continue;
				}

				b.prevX = b.x;
				b.prevY = b.y;
				b.x += b.vx * subDt;
				b.y += b.vy * subDt;
				if (b.scatterCooldown > 0) b.scatterCooldown -= subDt;

				if (b.x - BALL_RADIUS < 0) {
					b.x = BALL_RADIUS;
					b.vx = Math.abs(b.vx);
					b.wallBounces += 1;
					applyHorizontalStallGuard(b);
					this.events.wallBounce = true;
				} else if (b.x + BALL_RADIUS > CHAMBER_WIDTH) {
					b.x = CHAMBER_WIDTH - BALL_RADIUS;
					b.vx = -Math.abs(b.vx);
					b.wallBounces += 1;
					applyHorizontalStallGuard(b);
					this.events.wallBounce = true;
				}
				if (b.y - BALL_RADIUS < CHAMBER_PAD_TOP) {
					b.y = CHAMBER_PAD_TOP + BALL_RADIUS;
					b.vy = Math.abs(b.vy);
					b.wallBounces = 0;
					this.events.wallBounce = true;
				}
				if (b.y > LAUNCH_Y + 4) {
					b.active = false;
					if (this.nextLaunchX === null) this.nextLaunchX = clampLaunchX(b.x);
					continue;
				}

				// Pickups check
				for (let pIdx = 0; pIdx < MAX_PICKUPS; pIdx += 1) {
					const p = this.pickups[pIdx];
					if (!p.active) continue;
					const px = (p.col + 0.5) * CELL_W;
					const py = CHAMBER_PAD_TOP + (p.row + 0.5) * CELL_H;
					const dx = b.x - px;
					const dy = b.y - py;
					if (dx * dx + dy * dy > 21 * 21) continue;
					if (p.kind === 'plus_ball') {
						p.active = false;
						this.ballCount = Math.min(MAX_BALLS - 10, this.ballCount + 1);
						if (this.ballCount > this.maxBalls) this.maxBalls = this.ballCount;
						this.events.plusBallPicked = true;
						this.emitPopup(px, py, '+1', '#62b38a');
						this.emitParticles(px, py, '#62b38a', 6);
					} else if (p.kind === 'laser_row') {
						p.triggeredThisTurn = true;
						this.triggerLaser(true, p.row);
					} else if (p.kind === 'laser_col') {
						p.triggeredThisTurn = true;
						this.triggerLaser(false, p.col);
					} else if (p.kind === 'scatter' && b.scatterCooldown <= 0) {
						p.triggeredThisTurn = true;
						b.scatterCooldown = 0.22;
						const newAng = -(0.28 + this.rng() * 0.72) * Math.PI;
						b.vx = Math.cos(newAng) * BALL_SPEED;
						b.vy = Math.sin(newAng) * BALL_SPEED;
						this.events.scatterTriggered = true;
						this.emitParticles(px, py, '#e2c275', 6);
					}
				}

				// Bricks check
				for (let k = 0; k < MAX_BRICKS; k += 1) {
					const br = this.bricks[k];
					if (!br.active) continue;
					if (resolveBallBrickCollision(b, br)) {
						b.wallBounces = 0;
						this.damageBrick(br, 1, true);
						break;
					}
				}

				activeBalls += 1;
			}
		}

		if (this.pendingEmit === 0 && activeBalls === 0) {
			this.finishTurn();
		}
		return this.events;
	}

	public getSnapshot(): RicochetSnapshot {
		return {
			phase: this.phase,
			turn: this.turn,
			score: this.score,
			ballCount: this.ballCount,
			maxBalls: this.maxBalls,
			bricksBroken: this.bricksBroken,
			turnCombo: this.turnCombo,
			fastForward: this.fastForward,
			dangerActive: this.dangerActive,
			nextLaunchX: this.nextLaunchX
		};
	}
}
