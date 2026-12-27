import {
	SLIDE_HALO_RADIUS,
	SPEED_TIERS,
	WAVE_SLOPE,
	WORLD_CEILING_Y,
	WORLD_FLOOR_Y
} from '#lib/games/space-waves/game/constants.js';
import type { LevelDef, RacePoint } from '#lib/games/space-waves/game/types.js';
import {
	getRaceDifficultyParams,
	type RaceDifficulty
} from '#lib/games/space-waves/progression/leveling.js';

export const RACE_RIVAL_COUNT = 5;

export interface RaceGhostState {
	x: number;
	y: number;
	angleRad: number;
	alive: boolean;
	finished: boolean;
	holding: boolean;
	deadband: number;
	survivalRoll: number;
	crashX: number;
}

function nextSeeded(state: { seed: number }): number {
	let s = state.seed;
	s ^= s << 13;
	s ^= s >>> 17;
	s ^= s << 5;
	state.seed = s >>> 0;
	return (state.seed & 0xfffffff) / 0x10000000;
}

function sampleCenterlineY(centerline: readonly RacePoint[], x: number): number {
	const len = centerline.length;
	if (len === 0) return 6.0;
	if (x <= centerline[0].x) return centerline[0].y;
	if (x >= centerline[len - 1].x) return centerline[len - 1].y;
	for (let i = 0; i < len - 1; i += 1) {
		const a = centerline[i];
		const b = centerline[i + 1];
		if (x >= a.x && x <= b.x) {
			const span = b.x - a.x;
			const t = span > 0 ? (x - a.x) / span : 0;
			return a.y + (b.y - a.y) * t;
		}
	}
	return centerline[len - 1].y;
}

/**
 * Pure deterministic 5-rival AI ghost simulator for Race mode.
 * Zero DOM/Pixi imports; zero per-tick allocations.
 */
export class RaceAiDirector {
	public readonly ghosts: RaceGhostState[] = [];
	public readonly progressOut: number[] = [0, 0, 0, 0, 0, 0];
	private centerline: readonly RacePoint[] = [];
	private lengthBlocks = 200;
	private vx: number = SPEED_TIERS[1.0];
	private slopeK: number = WAVE_SLOPE.normal;
	private active = false;

	public reset(level: LevelDef, seed = 0x51a7beef, difficulty: RaceDifficulty = 'easy'): void {
		this.lengthBlocks = Math.max(1, level.lengthBlocks);
		this.vx = SPEED_TIERS[level.speedTier];
		this.slopeK = WAVE_SLOPE[level.waveMode];
		this.centerline =
			level.raceCenterline && level.raceCenterline.length >= 2
				? level.raceCenterline
				: [
						{ x: 0, y: level.spawnY },
						{ x: this.lengthBlocks * 0.5, y: level.spawnY },
						{ x: this.lengthBlocks, y: level.spawnY }
					];
		this.active = true;

		const params = getRaceDifficultyParams(difficulty);
		const dbSpan = params.maxDeadband - params.minDeadband;
		const svSpan = params.maxSurvival - params.minSurvival;
		const rng = { seed: seed >>> 0 || 1 };
		this.ghosts.length = 0;
		for (let i = 0; i < RACE_RIVAL_COUNT; i += 1) {
			const deadband = params.minDeadband + nextSeeded(rng) * dbSpan;
			const survivalChance = params.minSurvival + nextSeeded(rng) * svSpan;
			const survives = nextSeeded(rng) < survivalChance;
			const crashFraction = 0.22 + nextSeeded(rng) * 0.65;
			this.ghosts.push({
				x: 0,
				y: level.spawnY,
				angleRad: 0,
				alive: true,
				finished: false,
				holding: false,
				deadband,
				survivalRoll: survivalChance,
				crashX: survives ? Number.POSITIVE_INFINITY : this.lengthBlocks * crashFraction
			});
		}
		this.progressOut.fill(0);
	}

	public stop(): void {
		this.active = false;
	}

	public isActive(): boolean {
		return this.active;
	}

	public step(dt: number, playerX: number): void {
		if (!this.active) return;
		this.progressOut[0] = Math.max(0, Math.min(1, playerX / this.lengthBlocks));

		for (let i = 0; i < this.ghosts.length; i += 1) {
			const g = this.ghosts[i];
			if (!g.alive || g.finished) {
				this.progressOut[i + 1] = Math.max(0, Math.min(1, g.x / this.lengthBlocks));
				continue;
			}
			const targetY = sampleCenterlineY(this.centerline, g.x + 0.8);
			if (g.y < targetY - g.deadband) g.holding = true;
			else if (g.y > targetY + g.deadband) g.holding = false;

			const vy = g.holding ? this.slopeK * this.vx : -this.slopeK * this.vx;
			g.x += this.vx * dt;
			g.y += vy * dt;
			g.angleRad = g.holding ? Math.atan(this.slopeK) : -Math.atan(this.slopeK);

			const minY = WORLD_FLOOR_Y + SLIDE_HALO_RADIUS;
			const maxY = WORLD_CEILING_Y - SLIDE_HALO_RADIUS;
			if (g.y < minY) g.y = minY;
			else if (g.y > maxY) g.y = maxY;

			if (g.x >= g.crashX) {
				g.alive = false;
			} else if (g.x >= this.lengthBlocks) {
				g.x = this.lengthBlocks;
				g.finished = true;
			}
			this.progressOut[i + 1] = Math.max(0, Math.min(1, g.x / this.lengthBlocks));
		}
	}
}
