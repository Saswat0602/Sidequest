import {
	BLOCKS_PER_METER,
	FATAL_CORE_RADIUS,
	SLIDE_HALO_RADIUS,
	SPEED_TIERS,
	WAVE_SLOPE,
	WORLD_CEILING_Y,
	WORLD_FLOOR_Y
} from '#lib/games/space-waves/game/constants.js';
import {
	buildSpatialIndex,
	evalObstaclePos,
	type EvalPos,
	type SpatialObstacle
} from '#lib/games/space-waves/game/obstacle-eval.js';
import {
	resolveSlope45,
	sweptCircleHitsAABB,
	sweptCircleHitsSaw,
	sweptCircleHitsSpike,
	sweptCircleHitsSpikeStrip,
	trySlideOnBlock,
	type SlideResult
} from '#lib/games/space-waves/game/swept-collision.js';
import type { LevelDef, PracticeCheckpoint } from '#lib/games/space-waves/game/types.js';

export interface SimEvents {
	crashed: boolean;
	finished: boolean;
	diamondsPicked: number;
	pickedDiamondIds: string[];
	starCoinsPicked: number;
	pickedStarCoinIds: string[];
	directionChanged: boolean;
	slideChanged: boolean;
}

/**
 * Pure deterministic 240 Hz Wave simulation stepper (zero DOM, zero Pixi, zero heap churn).
 */
export class WaveSimulation {
	prevX = 0;
	prevY = 6.0;
	currX = 0;
	currY = 6.0;
	elapsedLevelTime = 0;

	isHolding = false;
	isSliding = false;
	targetAngleRad = -Math.PI * 0.25;
	activeWindowStart = 0;

	private level: LevelDef | null = null;
	private spatial: SpatialObstacle[] = [];
	private vx: number = SPEED_TIERS[1.0];
	private baseVx: number = SPEED_TIERS[1.0];
	private slopeK: number = WAVE_SLOPE.normal;
	private readonly checkpoints: PracticeCheckpoint[] = [];

	private readonly evalScratch: EvalPos = { x: 0, y: 0 };
	private readonly slideScratch: SlideResult = { clampedY: 0, didSlide: false, slideAngleRad: 0 };
	private endlessMode = false;
	readonly events: SimEvents = {
		crashed: false,
		finished: false,
		diamondsPicked: 0,
		pickedDiamondIds: [],
		starCoinsPicked: 0,
		pickedStarCoinIds: [],
		directionChanged: false,
		slideChanged: false
	};

	loadLevel(level: LevelDef, endless = false): void {
		this.level = level;
		this.endlessMode = endless;
		this.spatial = buildSpatialIndex(level.obstacles);
		this.baseVx = SPEED_TIERS[level.speedTier];
		this.vx = this.baseVx;
		this.slopeK = WAVE_SLOPE[level.waveMode];
		this.checkpoints.length = 0;
		this.resetTo(0, level.spawnY, 0, false);
	}

	/** Replaces active spatial obstacles during Endless streaming while preserving kinematics. */
	setEndlessObstacles(obstacles: LevelDef['obstacles'], collectedIds?: ReadonlySet<string>): void {
		const next = buildSpatialIndex(obstacles);
		if (collectedIds && collectedIds.size > 0) {
			for (let i = 0; i < next.length; i += 1) {
				if (collectedIds.has(next[i].def.id)) next[i].collected = true;
			}
		}
		this.spatial = next;
		this.activeWindowStart = 0;
		while (
			this.activeWindowStart < this.spatial.length &&
			this.spatial[this.activeWindowStart].maxX < this.currX - 1.5
		) {
			this.activeWindowStart += 1;
		}
	}

	isEndless(): boolean {
		return this.endlessMode;
	}

	getLoadedLevel(): LevelDef | null {
		return this.level;
	}

	getSpeed(): number {
		return this.vx;
	}

	/** Gently scales horizontal speed during Endless runs without breaking determinism. */
	setSpeedMultiplier(multiplier: number): void {
		const clamped = Math.max(0.5, Math.min(1.35, multiplier));
		this.vx = this.baseVx * clamped;
	}

	getSlope(): number {
		return this.slopeK;
	}

	getCheckpoints(): readonly PracticeCheckpoint[] {
		return this.checkpoints;
	}

	pushCheckpoint(): PracticeCheckpoint {
		const cp: PracticeCheckpoint = {
			x: this.currX,
			y: this.currY,
			elapsedLevelTime: this.elapsedLevelTime,
			isHolding: this.isHolding
		};
		this.checkpoints.push(cp);
		return cp;
	}

	popCheckpoint(): PracticeCheckpoint | undefined {
		return this.checkpoints.pop();
	}

	clearCheckpoints(): void {
		this.checkpoints.length = 0;
	}

	/** Reset position and immediately copy prev = curr so interpolation never streaks. */
	resetTo(x: number, y: number, elapsedTime: number, holding: boolean): void {
		this.prevX = x;
		this.prevY = y;
		this.currX = x;
		this.currY = y;
		this.elapsedLevelTime = elapsedTime;
		this.isHolding = holding;
		this.isSliding = false;
		this.targetAngleRad = holding ? Math.atan(this.slopeK) : -Math.atan(this.slopeK);

		this.activeWindowStart = 0;
		while (
			this.activeWindowStart < this.spatial.length &&
			this.spatial[this.activeWindowStart].maxX < x - 1.5
		) {
			this.activeWindowStart += 1;
		}
		if (x === 0) {
			for (let i = 0; i < this.spatial.length; i += 1) {
				this.spatial[i].collected = false;
			}
		}
	}

	getProgressPct(): number {
		if (!this.level || this.level.lengthBlocks <= 0) return 0;
		const raw = (this.currX / this.level.lengthBlocks) * 100;
		return raw < 0 ? 0 : raw > 100 ? 100 : Math.floor(raw);
	}

	getMeters(): number {
		return Math.floor(this.currX / BLOCKS_PER_METER);
	}

	/** Execute one deterministic 240 Hz step. */
	step(holdingNow: boolean, dt: number): SimEvents {
		const ev = this.events;
		ev.crashed = false;
		ev.finished = false;
		ev.diamondsPicked = 0;
		ev.pickedDiamondIds.length = 0;
		ev.starCoinsPicked = 0;
		ev.pickedStarCoinIds.length = 0;
		ev.directionChanged = holdingNow !== this.isHolding;
		ev.slideChanged = false;
		if (!this.level) return ev;

		const wasSliding = this.isSliding;
		this.isHolding = holdingNow;
		this.prevX = this.currX;
		this.prevY = this.currY;
		this.elapsedLevelTime += dt;

		const vy = holdingNow ? this.slopeK * this.vx : -this.slopeK * this.vx;
		this.currX += this.vx * dt;
		this.currY += vy * dt;

		let slidingNow = false;
		let nextAngle = holdingNow ? Math.atan(this.slopeK) : -Math.atan(this.slopeK);
		const allowSlide = this.level.allowSafeSlide;

		// Implicit world floor & ceiling bounds
		if (this.currY - SLIDE_HALO_RADIUS <= WORLD_FLOOR_Y) {
			if (!allowSlide) {
				if (this.currY - FATAL_CORE_RADIUS <= WORLD_FLOOR_Y) {
					ev.crashed = true;
					return ev;
				}
			} else {
				this.currY = WORLD_FLOOR_Y + SLIDE_HALO_RADIUS;
				slidingNow = true;
				nextAngle = 0;
			}
		} else if (this.currY + SLIDE_HALO_RADIUS >= WORLD_CEILING_Y) {
			if (!allowSlide) {
				if (this.currY + FATAL_CORE_RADIUS >= WORLD_CEILING_Y) {
					ev.crashed = true;
					return ev;
				}
			} else {
				this.currY = WORLD_CEILING_Y - SLIDE_HALO_RADIUS;
				slidingNow = true;
				nextAngle = 0;
			}
		}

		const windowMinX = this.prevX - 1.5;
		const windowMaxX = this.currX + 1.5;
		const spatial = this.spatial;
		const len = spatial.length;
		while (this.activeWindowStart < len && spatial[this.activeWindowStart].maxX < windowMinX) {
			this.activeWindowStart += 1;
		}

		// Pass 1: safe surface slide clamping + corner-bevel forgiveness
		if (allowSlide) {
			for (let i = this.activeWindowStart; i < len; i += 1) {
				const entry = spatial[i];
				if (entry.minX > windowMaxX) break;
				const obs = entry.def;
				if (obs.type === 'block' && obs.slideable !== false) {
					if (
						trySlideOnBlock(
							this.prevY,
							this.currX,
							this.currY,
							wasSliding,
							holdingNow,
							obs,
							this.slideScratch
						)
					) {
						this.currY = this.slideScratch.clampedY;
						slidingNow = true;
						nextAngle = this.slideScratch.slideAngleRad;
					}
				} else if (obs.type === 'slope45') {
					const res = resolveSlope45(
						this.prevX,
						this.prevY,
						this.currX,
						this.currY,
						holdingNow,
						this.slopeK,
						true,
						obs,
						this.slideScratch
					);
					if (res === 1) {
						this.currY = this.slideScratch.clampedY;
						slidingNow = true;
						nextAngle = this.slideScratch.slideAngleRad;
					} else if (res === 2) {
						ev.crashed = true;
						return ev;
					}
				}
			}
		}

		// Pass 2: fatal core checks, pickups & finish line
		for (let i = this.activeWindowStart; i < len; i += 1) {
			const entry = spatial[i];
			if (entry.minX > windowMaxX) break;
			if (this.checkFatalOrPickup(entry, holdingNow, allowSlide, ev)) return ev;
		}

		if (!this.endlessMode && this.currX >= this.level.lengthBlocks) ev.finished = true;
		this.isSliding = slidingNow;
		this.targetAngleRad = nextAngle;
		ev.slideChanged = slidingNow !== wasSliding;
		return ev;
	}

	private checkFatalOrPickup(
		entry: SpatialObstacle,
		holdingNow: boolean,
		allowSlide: boolean,
		ev: SimEvents
	): boolean {
		const obs = entry.def;
		if (obs.type === 'block') {
			const w = obs.w ?? 1;
			const h = obs.h ?? 1;
			if (
				sweptCircleHitsAABB(
					this.prevX,
					this.prevY,
					this.currX,
					this.currY,
					FATAL_CORE_RADIUS,
					obs.x,
					obs.y,
					obs.x + w,
					obs.y + h
				)
			) {
				ev.crashed = true;
				return true;
			}
		} else if (obs.type === 'slope45' && !allowSlide) {
			if (
				resolveSlope45(
					this.prevX,
					this.prevY,
					this.currX,
					this.currY,
					holdingNow,
					this.slopeK,
					false,
					obs,
					this.slideScratch
				) === 2
			) {
				ev.crashed = true;
				return true;
			}
		} else if (obs.type === 'spike' || obs.type === 'miniSpike') {
			if (sweptCircleHitsSpike(this.prevX, this.prevY, this.currX, this.currY, obs)) {
				ev.crashed = true;
				return true;
			}
		} else if (obs.type === 'spikeStrip') {
			if (sweptCircleHitsSpikeStrip(this.prevX, this.prevY, this.currX, this.currY, obs)) {
				ev.crashed = true;
				return true;
			}
		} else if (obs.type === 'saw' || obs.type === 'movingSaw' || obs.type === 'orbMine') {
			evalObstaclePos(obs, this.elapsedLevelTime, this.evalScratch);
			if (
				sweptCircleHitsSaw(
					this.prevX,
					this.prevY,
					this.currX,
					this.currY,
					this.evalScratch.x,
					this.evalScratch.y,
					obs.r ?? (obs.type === 'orbMine' ? 0.65 : 1.0)
				)
			) {
				ev.crashed = true;
				return true;
			}
		} else if (obs.type === 'diamond' && !entry.collected) {
			const r = (obs.r ?? 0.45) + SLIDE_HALO_RADIUS;
			const dx = this.currX - obs.x;
			const dy = this.currY - obs.y;
			if (dx * dx + dy * dy <= r * r) {
				entry.collected = true;
				ev.diamondsPicked += 1;
				ev.pickedDiamondIds.push(obs.id);
			}
		} else if (obs.type === 'starCoin' && !entry.collected) {
			const r = (obs.r ?? 0.55) + SLIDE_HALO_RADIUS;
			const dx = this.currX - obs.x;
			const dy = this.currY - obs.y;
			if (dx * dx + dy * dy <= r * r) {
				entry.collected = true;
				ev.starCoinsPicked += 1;
				ev.pickedStarCoinIds.push(obs.id);
			}
		} else if (!this.endlessMode && obs.type === 'finishLine' && this.currX >= obs.x) {
			ev.finished = true;
			return true;
		}
		return false;
	}
}
