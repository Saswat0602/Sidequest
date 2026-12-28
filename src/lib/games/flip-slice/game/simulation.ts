import { BLADE_PROFILES, TARGET_SCORING } from '#lib/games/flip-slice/game/blades.js';
import {
	FLIP_SLICE_ARMOR_PIERCE_MIN_ANG_VEL,
	FLIP_SLICE_BASE_GRAVITY,
	FLIP_SLICE_CEIL_Y,
	FLIP_SLICE_COMBO_WINDOW_SEC,
	FLIP_SLICE_FEVER_DECAY_PER_SEC,
	FLIP_SLICE_FEVER_DURATION_SEC,
	FLIP_SLICE_FEVER_IDLE_DELAY_SEC,
	FLIP_SLICE_FINISH_SLOWMO_SCALE,
	FLIP_SLICE_FINISH_SLOWMO_SEC,
	FLIP_SLICE_HALF_POOL_CAP,
	FLIP_SLICE_HANDLE_BOUNCE_RESTITUTION,
	FLIP_SLICE_HANDLE_LOCAL_RATIO,
	FLIP_SLICE_HEAVY_HIT_STOP_SEC,
	FLIP_SLICE_HIT_STOP_SEC,
	FLIP_SLICE_PARTICLE_POOL_CAP,
	FLIP_SLICE_PIT_Y,
	FLIP_SLICE_POPUP_POOL_CAP,
	FLIP_SLICE_TAP_BUFFER_SEC,
	FLIP_SLICE_TAP_COOLDOWN_SEC,
	FLIP_SLICE_TIP_LOCAL_RATIO,
	FLIP_SLICE_TRAIL_POOL_CAP
} from '#lib/games/flip-slice/game/constants.js';
import { evaluateFlipSliceRank } from '#lib/games/flip-slice/game/rules.js';
import {
	createMulberry32,
	type BladeId,
	type BladeProfile,
	type BladeState,
	type FlipSliceFrameEvents,
	type FlipSliceHudSnapshot,
	type FlipSliceMode,
	type FlipSlicePhase,
	type FlipSliceStageDef,
	type HazardOrPlatformDef,
	type ParticleSlot,
	type PopupSlot,
	type RuntimeGate,
	type RuntimeTarget,
	type SplitHalfSlot,
	type TargetKind,
	type TrailPoint
} from '#lib/games/flip-slice/game/types.js';

function createEmptyEvents(): FlipSliceFrameEvents {
	return {
		flipped: false,
		flipAlt: false,
		slicedClean: false,
		sliceComboStep: 1,
		slicedCrystal: false,
		slicedArmor: false,
		coinCollected: false,
		armorClang: false,
		anvilClang: false,
		padStick: false,
		handleBounce: false,
		bouncePad: false,
		gateLow: false,
		gateHigh: false,
		feverStarted: false,
		finishStick: false,
		shattered: false,
		shakeMag: 0,
		shakeDuration: 0
	};
}

function resetEvents(ev: FlipSliceFrameEvents): void {
	ev.flipped = false;
	ev.flipAlt = false;
	ev.slicedClean = false;
	ev.sliceComboStep = 1;
	ev.slicedCrystal = false;
	ev.slicedArmor = false;
	ev.coinCollected = false;
	ev.armorClang = false;
	ev.anvilClang = false;
	ev.padStick = false;
	ev.handleBounce = false;
	ev.bouncePad = false;
	ev.gateLow = false;
	ev.gateHigh = false;
	ev.feverStarted = false;
	ev.finishStick = false;
	ev.shattered = false;
	ev.shakeMag = 0;
	ev.shakeDuration = 0;
}

function distSqToSegment(
	px: number,
	py: number,
	ax: number,
	ay: number,
	bx: number,
	by: number
): number {
	const abx = bx - ax;
	const aby = by - ay;
	const lenSq = abx * abx + aby * aby;
	if (lenSq <= 1e-6) {
		const dx = px - ax;
		const dy = py - ay;
		return dx * dx + dy * dy;
	}
	let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
	if (t < 0) t = 0;
	else if (t > 1) t = 1;
	const cx = ax + t * abx - px;
	const cy = ay + t * aby - py;
	return cx * cx + cy * cy;
}

function segmentCrossesVertical(
	ax: number,
	ay: number,
	bx: number,
	by: number,
	vx: number,
	yMin: number,
	yMax: number
): boolean {
	const minX = ax < bx ? ax : bx;
	const maxX = ax > bx ? ax : bx;
	if (vx < minX || vx > maxX) return false;
	const dx = bx - ax;
	if (Math.abs(dx) <= 1e-5) return ay >= yMin && ay <= yMax;
	const t = (vx - ax) / dx;
	const y = ay + t * (by - ay);
	return y >= yMin && y <= yMax;
}

export interface BladeEndpoints {
	tipX: number;
	tipY: number;
	baseX: number;
	baseY: number;
}

export function computeBladeEndpoints(
	x: number,
	y: number,
	angle: number,
	length: number,
	out: BladeEndpoints
): void {
	const sin = Math.sin(angle);
	const cos = Math.cos(angle);
	const tipDist = -length * FLIP_SLICE_TIP_LOCAL_RATIO;
	const baseDist = length * FLIP_SLICE_HANDLE_LOCAL_RATIO;
	out.tipX = x + sin * tipDist;
	out.tipY = y - cos * tipDist;
	out.baseX = x - sin * baseDist;
	out.baseY = y + cos * baseDist;
}

export class FlipSliceSimulation {
	public phase: FlipSlicePhase = 'menu';
	public mode: FlipSliceMode = 'campaign';
	public equippedBlade: BladeId = 'tactical_tanto';
	public stage: FlipSliceStageDef;
	public readonly blade: BladeState = {
		x: 110,
		y: 360,
		prevX: 110,
		prevY: 360,
		vx: 0,
		vy: 0,
		angle: 0,
		prevAngle: 0,
		angularVel: 0,
		stuck: true,
		stuckToTower: false,
		stuckSurfaceY: 360,
		tapCooldown: 0,
		tapBufferTimer: 0,
		flipAlt: false
	};

	public targets: RuntimeTarget[] = [];
	public gates: RuntimeGate[] = [];
	public readonly halves: SplitHalfSlot[] = [];
	public readonly particles: ParticleSlot[] = [];
	public readonly popups: PopupSlot[] = [];
	public readonly trail: TrailPoint[] = [];
	public readonly events: FlipSliceFrameEvents = createEmptyEvents();

	public score = 0;
	public rawBankScore = 0;
	public gateMultiplier = 1;
	public finishMultiplier = 1;
	public combo = 0;
	public maxCombo = 0;
	public comboTimer = 0;
	public slicesCount = 0;
	public coinsRun = 0;
	public feverCharge = 0;
	public feverActive = false;
	public feverRemaining = 0;
	public feverIdleTimer = 0;
	public hitStopTimer = 0;
	public slowMoTimer = 0;
	public armorHintTimer = 0;
	public simTime = 0;
	public durationMs = 0;
	public failReason: 'hazard' | 'pit' | null = null;

	public trailCursor = 0;
	private halfCursor = 0;
	private particleCursor = 0;
	private popupCursor = 0;
	private pendingFlipEvent = false;
	private pendingFlipAlt = false;
	private rng: () => number = createMulberry32(1337);
	private phaseBeforePause: FlipSlicePhase = 'playing';
	private readonly currEnds: BladeEndpoints = { tipX: 0, tipY: 0, baseX: 0, baseY: 0 };
	private readonly prevEnds: BladeEndpoints = { tipX: 0, tipY: 0, baseX: 0, baseY: 0 };

	constructor(initialStage: FlipSliceStageDef) {
		this.stage = initialStage;
		for (let i = 0; i < FLIP_SLICE_HALF_POOL_CAP; i += 1) {
			this.halves.push({
				active: false,
				x: 0,
				y: 0,
				vx: 0,
				vy: 0,
				rot: 0,
				rotVel: 0,
				alpha: 0,
				size: 32,
				kind: 'neon_cube',
				side: 'left'
			});
		}
		for (let i = 0; i < FLIP_SLICE_PARTICLE_POOL_CAP; i += 1) {
			this.particles.push({
				active: false,
				x: 0,
				y: 0,
				vx: 0,
				vy: 0,
				size: 4,
				color: '#e05a55',
				life: 0,
				maxLife: 0.3,
				kind: 'spark',
				angle: 0
			});
		}
		for (let i = 0; i < FLIP_SLICE_POPUP_POOL_CAP; i += 1) {
			this.popups.push({
				active: false,
				x: 0,
				y: 0,
				vy: -55,
				text: '',
				color: '#f4f4f1',
				life: 0,
				maxLife: 0.65
			});
		}
		for (let i = 0; i < FLIP_SLICE_TRAIL_POOL_CAP; i += 1) {
			this.trail.push({
				active: false,
				tipX: 0,
				tipY: 0,
				baseX: 0,
				baseY: 0,
				age: 1,
				fever: false
			});
		}
		this.loadStage(initialStage, 'campaign', 'tactical_tanto', 1337, 'menu');
	}

	public getBladeProfile(): BladeProfile {
		return BLADE_PROFILES[this.equippedBlade];
	}

	public loadStage(
		stage: FlipSliceStageDef,
		mode: FlipSliceMode,
		bladeId: BladeId,
		seed: number,
		startPhase: FlipSlicePhase = 'playing'
	): void {
		this.stage = stage;
		this.mode = mode;
		this.equippedBlade = bladeId;
		this.rng = createMulberry32(seed);
		this.phase = startPhase;
		this.failReason = null;

		const [sx, sy] = stage.spawn;
		this.blade.x = sx;
		this.blade.y = sy;
		this.blade.prevX = sx;
		this.blade.prevY = sy;
		this.blade.vx = 0;
		this.blade.vy = 0;
		this.blade.angle = Math.PI;
		this.blade.prevAngle = Math.PI;
		this.blade.angularVel = 0;
		this.blade.stuck = true;
		this.blade.stuckToTower = false;
		this.blade.stuckSurfaceY = sy;
		this.blade.tapCooldown = 0;
		this.blade.tapBufferTimer = 0;
		this.blade.flipAlt = false;

		this.targets = stage.targets.map((t) => {
			const spec = TARGET_SCORING[t.kind];
			return {
				kind: t.kind,
				originX: t.x,
				originY: t.y,
				x: t.x,
				y: t.y,
				radius: spec.radius,
				baseScore: t.baseScore,
				coinValue: t.coinValue,
				requiresArmorPierce: t.requiresArmorPierce ?? spec.requiresArmorPierce,
				motion: t.motion ?? null,
				sliced: false,
				clangCooldown: 0
			};
		});
		this.gates = stage.gates.map((g) => ({
			x: g.x,
			y: g.y,
			height: g.height,
			multiplier: g.multiplier,
			sprite: g.sprite,
			triggered: false
		}));

		for (let i = 0; i < this.halves.length; i += 1) this.halves[i].active = false;
		for (let i = 0; i < this.particles.length; i += 1) this.particles[i].active = false;
		for (let i = 0; i < this.popups.length; i += 1) this.popups[i].active = false;
		for (let i = 0; i < this.trail.length; i += 1) this.trail[i].active = false;

		this.score = 0;
		this.rawBankScore = 0;
		this.gateMultiplier = 1;
		this.finishMultiplier = 1;
		this.combo = 0;
		this.maxCombo = 0;
		this.comboTimer = 0;
		this.slicesCount = 0;
		this.coinsRun = 0;
		this.feverCharge = 0;
		this.feverActive = false;
		this.feverRemaining = 0;
		this.feverIdleTimer = 0;
		this.hitStopTimer = 0;
		this.slowMoTimer = 0;
		this.armorHintTimer = 0;
		this.simTime = 0;
		this.durationMs = 0;
		this.pendingFlipEvent = false;
		this.pendingFlipAlt = false;
		this.trailCursor = 0;
		resetEvents(this.events);
	}

	/** Requests a blade flip; buffered across 38ms hit-stop and short tap cooldown. */
	public requestFlip(): void {
		if (this.phase !== 'playing') return;
		this.blade.tapBufferTimer = FLIP_SLICE_TAP_BUFFER_SEC;
		if (this.hitStopTimer <= 0 && this.blade.tapCooldown <= 0) {
			this.executeFlip();
			this.pendingFlipEvent = true;
			this.pendingFlipAlt = this.blade.flipAlt;
		}
	}

	public setPaused(paused: boolean): void {
		if (paused && (this.phase === 'playing' || this.phase === 'finish_slowmo')) {
			this.phaseBeforePause = this.phase;
			this.phase = 'paused';
		} else if (!paused && this.phase === 'paused') {
			this.phase = this.phaseBeforePause;
		}
	}

	public step(dt: number): FlipSliceFrameEvents {
		resetEvents(this.events);
		if (this.pendingFlipEvent) {
			this.events.flipped = true;
			this.events.flipAlt = this.pendingFlipAlt;
			this.pendingFlipEvent = false;
		}
		if (this.phase === 'paused' || this.phase === 'menu' || this.phase === 'stage_clear') {
			return this.events;
		}
		if (this.phase === 'shattered') {
			this.stepFx(dt);
			return this.events;
		}

		if (this.armorHintTimer > 0) this.armorHintTimer = Math.max(0, this.armorHintTimer - dt);
		if (this.blade.tapCooldown > 0) {
			this.blade.tapCooldown = Math.max(0, this.blade.tapCooldown - dt);
		}
		if (this.blade.tapBufferTimer > 0) {
			this.blade.tapBufferTimer = Math.max(0, this.blade.tapBufferTimer - dt);
		}

		if (this.phase === 'finish_slowmo') {
			this.slowMoTimer -= dt;
			this.stepFx(dt * FLIP_SLICE_FINISH_SLOWMO_SCALE);
			if (this.slowMoTimer <= 0) {
				this.phase = 'stage_clear';
			}
			return this.events;
		}

		this.durationMs += dt * 1000;
		if (this.hitStopTimer > 0) {
			this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
			return this.events;
		}

		if (this.blade.tapBufferTimer > 0 && this.blade.tapCooldown <= 0) {
			this.executeFlip();
		}

		this.simTime += dt;
		this.stepTimers(dt);
		this.stepTargets(dt);
		this.stepBladeMotion(dt);
		this.stepCollisions();
		this.stepFx(dt);
		this.pushTrailPoint(dt);
		this.score = Math.round(this.rawBankScore * this.gateMultiplier * this.finishMultiplier);
		return this.events;
	}

	private executeFlip(): void {
		const spec = this.getBladeProfile();
		this.blade.stuck = false;
		this.blade.stuckToTower = false;
		this.blade.vx = spec.launchVx;
		this.blade.vy = -spec.launchVy;
		this.blade.angularVel = spec.flipTorqueRadPerSec;
		this.blade.tapCooldown = FLIP_SLICE_TAP_COOLDOWN_SEC;
		this.blade.tapBufferTimer = 0;
		this.blade.flipAlt = !this.blade.flipAlt;
		this.events.flipped = true;
		this.events.flipAlt = this.blade.flipAlt;
	}

	private stepTimers(dt: number): void {
		if (this.comboTimer > 0) {
			this.comboTimer -= dt;
			if (this.comboTimer <= 0) this.combo = 0;
		}
		if (this.feverActive) {
			this.feverRemaining -= dt;
			if (this.feverRemaining <= 0) {
				this.feverActive = false;
				this.feverCharge = 0;
				this.feverRemaining = 0;
			}
		} else if (this.feverCharge > 0) {
			this.feverIdleTimer += dt;
			if (this.feverIdleTimer >= FLIP_SLICE_FEVER_IDLE_DELAY_SEC) {
				this.feverCharge = Math.max(0, this.feverCharge - FLIP_SLICE_FEVER_DECAY_PER_SEC * dt);
			}
		}
	}

	private stepTargets(dt: number): void {
		for (let i = 0; i < this.targets.length; i += 1) {
			const t = this.targets[i];
			if (t.clangCooldown > 0) t.clangCooldown = Math.max(0, t.clangCooldown - dt);
			if (t.sliced || !t.motion) continue;
			const offset =
				Math.sin(this.simTime * t.motion.speedHz * Math.PI * 2 + t.motion.phase) *
				t.motion.amplitude;
			if (t.motion.axis === 'x') t.x = t.originX + offset;
			else t.y = t.originY + offset;
		}
	}

	private stepBladeMotion(dt: number): void {
		const spec = this.getBladeProfile();
		const b = this.blade;
		b.prevX = b.x;
		b.prevY = b.y;
		b.prevAngle = b.angle;
		if (b.stuck) return;

		b.vy += FLIP_SLICE_BASE_GRAVITY * spec.gravityScale * dt;
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		b.angle += b.angularVel * dt;

		if (b.y < FLIP_SLICE_CEIL_Y) {
			b.y = FLIP_SLICE_CEIL_Y;
			if (b.vy < 0) b.vy = Math.abs(b.vy) * 0.35;
		}
		if (b.y > FLIP_SLICE_PIT_Y) {
			this.triggerShatter('pit');
		}
	}

	private stepCollisions(): void {
		if (this.phase !== 'playing') return;
		const spec = this.getBladeProfile();
		computeBladeEndpoints(
			this.blade.prevX,
			this.blade.prevY,
			this.blade.prevAngle,
			spec.bladeLength,
			this.prevEnds
		);
		computeBladeEndpoints(
			this.blade.x,
			this.blade.y,
			this.blade.angle,
			spec.bladeLength,
			this.currEnds
		);

		this.checkFinishTower();
		if (this.phase !== 'playing') return;
		this.checkMultiplierGates();
		this.checkTargets(spec);
		this.checkPlatformsAndHazards();
	}

	private checkTargets(spec: BladeProfile): void {
		const reachBonus = spec.sliceHitboxBonusPx;
		for (let i = 0; i < this.targets.length; i += 1) {
			const t = this.targets[i];
			if (t.sliced) continue;
			const hitR = t.radius + 10 + reachBonus;
			const r2 = hitR * hitR;
			const dCurr = distSqToSegment(
				t.x,
				t.y,
				this.currEnds.baseX,
				this.currEnds.baseY,
				this.currEnds.tipX,
				this.currEnds.tipY
			);
			const dSweep = distSqToSegment(
				t.x,
				t.y,
				this.prevEnds.tipX,
				this.prevEnds.tipY,
				this.currEnds.tipX,
				this.currEnds.tipY
			);
			if (dCurr > r2 && dSweep > r2) continue;

			const canPierceArmor =
				this.feverActive ||
				spec.canCleaveArmorAnySpeed ||
				Math.abs(this.blade.angularVel) >= FLIP_SLICE_ARMOR_PIERCE_MIN_ANG_VEL;
			if (t.requiresArmorPierce && !canPierceArmor) {
				if (t.clangCooldown <= 0) {
					t.clangCooldown = 0.28;
					this.blade.vx = -Math.abs(this.blade.vx) * 0.45 - 60;
					this.blade.vy = -210;
					this.blade.angularVel = -Math.max(6, Math.abs(this.blade.angularVel) * 0.65);
					this.armorHintTimer = 1.8;
					this.events.armorClang = true;
					this.events.shakeMag = Math.max(this.events.shakeMag, 4);
					this.events.shakeDuration = Math.max(this.events.shakeDuration, 0.14);
					this.spawnSparks(t.x, t.y, '#e8cb80', 8);
					this.spawnPopup(t.x, t.y - 26, 'SPIN FAST!', '#e8cb80');
				}
				continue;
			}
			this.sliceTarget(t, spec);
		}
	}

	private sliceTarget(t: RuntimeTarget, spec: BladeProfile): void {
		t.sliced = true;
		this.slicesCount += 1;
		this.combo += 1;
		if (this.combo > this.maxCombo) this.maxCombo = this.combo;
		this.comboTimer = FLIP_SLICE_COMBO_WINDOW_SEC;
		const feverMult = this.feverActive ? 2 : 1;
		const comboMult = 1 + Math.min(20, this.combo - 1) * 0.25;
		const gained = Math.round(t.baseScore * comboMult * feverMult);
		this.rawBankScore += gained;
		this.coinsRun += t.coinValue;
		const isHeavySlice = t.kind === 'armored_core' || t.kind === 'crystal_prism';
		this.hitStopTimer = isHeavySlice ? FLIP_SLICE_HEAVY_HIT_STOP_SEC : FLIP_SLICE_HIT_STOP_SEC;
		this.feverIdleTimer = 0;

		if (!this.feverActive) {
			const boost = TARGET_SCORING[t.kind].feverBoost;
			this.feverCharge = Math.min(1, this.feverCharge + boost);
			if (this.feverCharge >= 1) {
				this.feverActive = true;
				this.feverRemaining = FLIP_SLICE_FEVER_DURATION_SEC + spec.feverDurationBonusSec;
				this.events.feverStarted = true;
			}
		}

		if (t.kind === 'crystal_prism') this.events.slicedCrystal = true;
		else if (t.kind === 'armored_core') this.events.slicedArmor = true;
		else if (t.kind === 'coin_stack') this.events.coinCollected = true;
		else {
			this.events.slicedClean = true;
			this.events.sliceComboStep = Math.min(6, Math.max(1, this.combo));
		}
		this.events.shakeMag = Math.max(
			this.events.shakeMag,
			isHeavySlice ? 3.8 : this.feverActive ? 3.0 : 1.6
		);
		this.events.shakeDuration = Math.max(this.events.shakeDuration, isHeavySlice ? 0.12 : 0.08);

		const nx = Math.cos(this.blade.angle);
		const ny = Math.sin(this.blade.angle);
		this.spawnSplitHalf(t.x, t.y, t.kind, 'left', -nx * 140, -ny * 140 - 90, -4.5);
		this.spawnSplitHalf(t.x, t.y, t.kind, 'right', nx * 140, ny * 140 - 90, 4.5);
		this.spawnFlash(t.x, t.y, this.blade.angle);
		this.spawnSparks(t.x, t.y, t.kind === 'crystal_prism' ? '#68c3c9' : '#f4f4f1', 7);
		this.spawnPopup(t.x, t.y - 24, `+${gained}`, t.kind === 'coin_stack' ? '#d4ab4e' : '#f4f4f1');
	}

	private checkMultiplierGates(): void {
		for (let i = 0; i < this.gates.length; i += 1) {
			const g = this.gates[i];
			if (g.triggered) continue;
			const crossed =
				segmentCrossesVertical(
					this.blade.prevX,
					this.blade.prevY,
					this.blade.x,
					this.blade.y,
					g.x,
					g.y - g.height * 0.5,
					g.y + g.height * 0.5
				) ||
				segmentCrossesVertical(
					this.prevEnds.tipX,
					this.prevEnds.tipY,
					this.currEnds.tipX,
					this.currEnds.tipY,
					g.x,
					g.y - g.height * 0.5,
					g.y + g.height * 0.5
				);
			if (!crossed) continue;
			g.triggered = true;
			this.gateMultiplier = Math.min(20, this.gateMultiplier * g.multiplier);
			if (g.multiplier >= 5) this.events.gateHigh = true;
			else this.events.gateLow = true;
			this.spawnPopup(g.x, g.y - 30, `×${g.multiplier}!`, '#d4ab4e');
			this.spawnSparks(g.x, g.y, '#d4ab4e', 12);
		}
	}

	private checkPlatformsAndHazards(): void {
		const list = this.stage.platformsAndHazards;
		for (let i = 0; i < list.length; i += 1) {
			const p = list[i];
			if (p.kind === 'spike_beam' || p.kind === 'laser_barrier') {
				if (this.hitsHazard(p)) {
					this.triggerShatter('hazard');
					return;
				}
			} else if (p.kind === 'steel_anvil') {
				this.checkAnvil(p);
			} else if (p.kind === 'bounce_pad') {
				this.checkBouncePad(p);
			} else if (p.kind === 'landing_pad') {
				this.checkLandingPad(p);
			}
		}
	}

	private hitsHazard(p: HazardOrPlatformDef): boolean {
		const pad = 6;
		const xMin = p.x - p.width * 0.5 + pad;
		const xMax = p.x + p.width * 0.5 - pad;
		const yMin = p.y - p.height * 0.5 + pad;
		const yMax = p.y + p.height * 0.5 - pad;
		const bx = this.blade.x;
		const by = this.blade.y;
		if (bx + 12 >= xMin && bx - 12 <= xMax && by + 12 >= yMin && by - 12 <= yMax) return true;
		const tx = this.currEnds.tipX;
		const ty = this.currEnds.tipY;
		return tx >= xMin && tx <= xMax && ty >= yMin && ty <= yMax;
	}

	private checkAnvil(p: HazardOrPlatformDef): void {
		const hw = p.width * 0.5 + 10;
		const hh = p.height * 0.5 + 10;
		if (Math.abs(this.blade.x - p.x) > hw || Math.abs(this.blade.y - p.y) > hh) return;
		this.blade.vy = this.blade.y <= p.y ? -Math.max(290, Math.abs(this.blade.vy) * 0.6) : 240;
		this.blade.vx = -Math.max(110, Math.abs(this.blade.vx) * 0.55);
		this.blade.angularVel = -Math.max(8, Math.abs(this.blade.angularVel) * 0.8);
		this.blade.y = this.blade.y <= p.y ? p.y - hh - 2 : p.y + hh + 2;
		this.events.anvilClang = true;
		this.events.shakeMag = Math.max(this.events.shakeMag, 4.8);
		this.events.shakeDuration = Math.max(this.events.shakeDuration, 0.14);
		this.spawnSparks(this.blade.x, this.blade.y, '#e8cb80', 10);
	}

	private checkBouncePad(p: HazardOrPlatformDef): void {
		const top = p.y - p.height * 0.5;
		const hw = p.width * 0.5 + 12;
		if (Math.abs(this.blade.x - p.x) > hw) return;
		if (this.blade.vy < 0 || (this.currEnds.tipY < top - 4 && this.currEnds.baseY < top - 4))
			return;
		if (this.blade.y > p.y + p.height) return;
		const impulse = p.bounceImpulseY ?? 830;
		this.blade.y = top - 24;
		this.blade.vy = -impulse;
		this.blade.vx = Math.max(this.blade.vx, this.getBladeProfile().launchVx * 1.15);
		this.blade.angularVel = Math.max(this.blade.angularVel, 14.5);
		this.blade.stuck = false;
		this.events.bouncePad = true;
		this.spawnSparks(p.x, top, '#62b38a', 8);
	}

	private checkLandingPad(p: HazardOrPlatformDef): void {
		if (this.blade.stuck || this.blade.vy <= 0) return;
		const top = p.y - p.height * 0.5;
		const hw = p.width * 0.5 + 8;
		if (Math.abs(this.blade.x - p.x) > hw) return;
		const lowestY = Math.max(this.currEnds.tipY, this.currEnds.baseY);
		const prevLow = Math.max(this.prevEnds.tipY, this.prevEnds.baseY);
		if (lowestY < top || prevLow > top + 28) return;

		const tipDown = this.currEnds.tipY >= this.currEnds.baseY + 4;
		if (tipDown || this.feverActive) {
			this.blade.stuck = true;
			this.blade.vx = 0;
			this.blade.vy = 0;
			this.blade.angularVel = 0;
			this.blade.stuckSurfaceY = top;
			this.blade.y -= lowestY - top - 8;
			this.events.padStick = true;
			this.spawnSparks(this.currEnds.tipX, top, '#f4f4f1', 5);
		} else {
			this.blade.vy = -Math.max(260, this.blade.vy * FLIP_SLICE_HANDLE_BOUNCE_RESTITUTION);
			this.blade.vx *= 0.72;
			this.blade.angularVel = 9.5;
			this.blade.y = top - 28;
			this.events.handleBounce = true;
		}
	}

	private checkFinishTower(): void {
		const fx = this.stage.finishTowerX;
		const crossed =
			segmentCrossesVertical(
				this.blade.prevX,
				this.blade.prevY,
				this.blade.x,
				this.blade.y,
				fx,
				0,
				600
			) ||
			segmentCrossesVertical(
				this.prevEnds.tipX,
				this.prevEnds.tipY,
				this.currEnds.tipX,
				this.currEnds.tipY,
				fx,
				0,
				600
			);
		if (!crossed) return;

		let mult = 2;
		const segs = this.stage.finishTowerSegments;
		for (let i = 0; i < segs.length; i += 1) {
			const s = segs[i];
			if (this.blade.y >= s.yMin && this.blade.y <= s.yMax) {
				mult = s.mult;
				break;
			}
		}
		this.finishMultiplier = mult;
		this.score = Math.round(this.rawBankScore * this.gateMultiplier * this.finishMultiplier);
		this.coinsRun += mult * 10;
		this.blade.stuck = true;
		this.blade.stuckToTower = true;
		this.blade.x = fx - 12;
		this.blade.vx = 0;
		this.blade.vy = 0;
		this.blade.angularVel = 0;
		this.phase = 'finish_slowmo';
		this.slowMoTimer = FLIP_SLICE_FINISH_SLOWMO_SEC;
		this.events.finishStick = true;
		this.events.shakeMag = 6.5;
		this.events.shakeDuration = 0.25;
		this.spawnSparks(fx, this.blade.y, '#d4ab4e', 18);
		this.spawnPopup(fx - 20, this.blade.y - 34, `×${mult} TOWER!`, '#d4ab4e');
	}

	private triggerShatter(reason: 'hazard' | 'pit'): void {
		if (this.phase === 'shattered') return;
		this.phase = 'shattered';
		this.failReason = reason;
		this.events.shattered = true;
		this.events.shakeMag = 9;
		this.events.shakeDuration = 0.28;
		this.spawnSparks(this.blade.x, Math.min(this.blade.y, 560), '#e05a55', 22);
	}

	private spawnSplitHalf(
		x: number,
		y: number,
		kind: TargetKind,
		side: 'left' | 'right',
		vx: number,
		vy: number,
		rotVel: number
	): void {
		const slot = this.halves[this.halfCursor];
		this.halfCursor = (this.halfCursor + 1) % this.halves.length;
		slot.active = true;
		slot.x = x;
		slot.y = y;
		slot.vx = vx;
		slot.vy = vy;
		slot.rot = this.blade.angle;
		slot.rotVel = rotVel;
		slot.alpha = 1;
		slot.size = 36;
		slot.kind = kind;
		slot.side = side;
	}

	private spawnSparks(x: number, y: number, color: string, count: number): void {
		for (let i = 0; i < count; i += 1) {
			const p = this.particles[this.particleCursor];
			this.particleCursor = (this.particleCursor + 1) % this.particles.length;
			const ang = this.rng() * Math.PI * 2;
			const spd = 90 + this.rng() * 240;
			p.active = true;
			p.x = x;
			p.y = y;
			p.vx = Math.cos(ang) * spd;
			p.vy = Math.sin(ang) * spd - 60;
			p.size = 3 + this.rng() * 4;
			p.color = color;
			p.life = 0.24 + this.rng() * 0.24;
			p.maxLife = p.life;
			p.kind = 'spark';
			p.angle = ang;
		}
	}

	private spawnFlash(x: number, y: number, angle: number): void {
		const p = this.particles[this.particleCursor];
		this.particleCursor = (this.particleCursor + 1) % this.particles.length;
		p.active = true;
		p.x = x;
		p.y = y;
		p.vx = 0;
		p.vy = 0;
		p.size = 64;
		p.color = this.feverActive ? '#d4ab4e' : '#f4f4f1';
		p.life = 0.14;
		p.maxLife = 0.14;
		p.kind = 'flash';
		p.angle = angle;
	}

	private spawnPopup(x: number, y: number, text: string, color: string): void {
		const slot = this.popups[this.popupCursor];
		this.popupCursor = (this.popupCursor + 1) % this.popups.length;
		slot.active = true;
		slot.x = x;
		slot.y = y;
		slot.vy = -65;
		slot.text = text;
		slot.color = color;
		slot.life = 0.65;
		slot.maxLife = 0.65;
	}

	private pushTrailPoint(dt: number): void {
		for (let i = 0; i < this.trail.length; i += 1) {
			const tp = this.trail[i];
			if (!tp.active) continue;
			tp.age += dt * 4.2;
			if (tp.age >= 1) tp.active = false;
		}
		if (this.blade.stuck) return;
		const slot = this.trail[this.trailCursor];
		this.trailCursor = (this.trailCursor + 1) % this.trail.length;
		slot.active = true;
		slot.tipX = this.currEnds.tipX;
		slot.tipY = this.currEnds.tipY;
		slot.baseX = this.currEnds.baseX;
		slot.baseY = this.currEnds.baseY;
		slot.age = 0;
		slot.fever = this.feverActive;
	}

	private stepFx(dt: number): void {
		for (let i = 0; i < this.halves.length; i += 1) {
			const h = this.halves[i];
			if (!h.active) continue;
			h.vy += 980 * dt;
			h.x += h.vx * dt;
			h.y += h.vy * dt;
			h.rot += h.rotVel * dt;
			h.alpha -= dt * 1.15;
			if (h.alpha <= 0) h.active = false;
		}
		for (let i = 0; i < this.particles.length; i += 1) {
			const p = this.particles[i];
			if (!p.active) continue;
			p.life -= dt;
			if (p.life <= 0) {
				p.active = false;
				continue;
			}
			if (p.kind !== 'flash') {
				p.vy += 420 * dt;
				p.x += p.vx * dt;
				p.y += p.vy * dt;
			}
		}
		for (let i = 0; i < this.popups.length; i += 1) {
			const pop = this.popups[i];
			if (!pop.active) continue;
			pop.life -= dt;
			if (pop.life <= 0) {
				pop.active = false;
				continue;
			}
			pop.y += pop.vy * dt;
		}
	}

	public getSnapshot(): FlipSliceHudSnapshot {
		const progress = Math.min(
			100,
			Math.max(
				0,
				Math.round(
					((this.blade.x - this.stage.spawn[0]) /
						Math.max(1, this.stage.finishTowerX - this.stage.spawn[0])) *
						100
				)
			)
		);
		return {
			phase: this.phase,
			mode: this.mode,
			stageIndex: this.stage.index,
			stageTitle: this.stage.title,
			biome: this.stage.biome,
			score: this.score,
			rawBankScore: this.rawBankScore,
			gateMultiplier: this.gateMultiplier,
			finishMultiplier: this.finishMultiplier,
			combo: this.combo,
			maxCombo: this.maxCombo,
			slicesCount: this.slicesCount,
			totalTargets: this.targets.length,
			coinsRun: this.coinsRun,
			feverCharge: this.feverCharge,
			feverActive: this.feverActive,
			feverRemaining: this.feverRemaining,
			progressPct: progress,
			rank: evaluateFlipSliceRank(
				this.slicesCount,
				this.targets.length,
				this.maxCombo,
				this.finishMultiplier
			),
			armorHintVisible: this.armorHintTimer > 0,
			equippedBlade: this.equippedBlade,
			durationMs: this.durationMs,
			failReason: this.failReason
		};
	}
}
