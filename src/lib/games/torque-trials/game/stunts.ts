import type { TorqueStuntBreakdown } from '#lib/games/torque-trials/game/types.js';

export const AIR_TIME_MIN_SEC = 0.75;
export const WHEELIE_MIN_SEC = 1.1;
export const FLIP_BASE_COINS = 250;
export const AIR_TIME_COINS_PER_SEC = 160;
export const WHEELIE_COINS_PER_SEC = 120;
export const MILESTONE_METERS: readonly number[] = [
	100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000
];

export interface StuntLandingResult {
	coins: number;
	label: string | null;
	color: string;
	isFlip: boolean;
	isMilestone: boolean;
	isBestDistance: boolean;
}

export function resetStuntLandingResult(out: StuntLandingResult): void {
	out.coins = 0;
	out.label = null;
	out.color = '#d4ab4e';
	out.isFlip = false;
	out.isMilestone = false;
	out.isBestDistance = false;
}

/**
 * Tracks zero-allocation Hill Climb stunt bonuses, wheelies, flip direction combos,
 * distance milestones, and Personal Best flag crossings.
 */
export class TorqueStuntTracker {
	public pickupCoins = 0;
	public airCoins = 0;
	public flipCoins = 0;
	public wheelieCoins = 0;
	public milestoneCoins = 0;
	public stageBonusCoins = 0;
	public flipsLanded = 0;
	public bestWheelieSec = 0;
	public neckDanger = false;

	private wheelieTimer = 0;
	private nextMilestoneIdx = 0;
	private bestDistanceTarget = 0;
	private bestDistanceCrossed = false;

	public reset(priorBestMeters = 0): void {
		this.pickupCoins = 0;
		this.airCoins = 0;
		this.flipCoins = 0;
		this.wheelieCoins = 0;
		this.milestoneCoins = 0;
		this.stageBonusCoins = 0;
		this.flipsLanded = 0;
		this.bestWheelieSec = 0;
		this.neckDanger = false;
		this.wheelieTimer = 0;
		this.nextMilestoneIdx = 0;
		this.bestDistanceTarget = Math.max(0, Math.floor(priorBestMeters));
		this.bestDistanceCrossed = false;
	}

	public addPickupCoins(amount: number): void {
		if (amount > 0) this.pickupCoins += Math.floor(amount);
	}

	public addStageFinishBonus(stars: number, lengthMeters: number): number {
		const bonus = Math.round(stars * 120 + lengthMeters * 0.45);
		this.stageBonusCoins += bonus;
		return bonus;
	}

	public getTotalCoins(): number {
		return (
			this.pickupCoins +
			this.airCoins +
			this.flipCoins +
			this.wheelieCoins +
			this.milestoneCoins +
			this.stageBonusCoins
		);
	}

	public getBreakdown(): TorqueStuntBreakdown {
		return {
			pickupCoins: this.pickupCoins,
			airCoins: this.airCoins,
			flipCoins: this.flipCoins,
			wheelieCoins: this.wheelieCoins,
			milestoneCoins: this.milestoneCoins,
			stageBonusCoins: this.stageBonusCoins,
			totalCoins: this.getTotalCoins()
		};
	}

	public evaluateLanding(
		airtimeSec: number,
		flips: number,
		airAngleAccum: number,
		cleanLanding: boolean,
		out: StuntLandingResult
	): void {
		resetStuntLandingResult(out);
		if (flips > 0 && cleanLanding) {
			const isBackflip = airAngleAccum < 0;
			const mult = flips >= 3 ? 2.2 : flips === 2 ? 1.65 : 1.0;
			const earned = Math.round(flips * FLIP_BASE_COINS * mult);
			this.flipsLanded += flips;
			this.flipCoins += earned;
			out.coins += earned;
			out.isFlip = true;
			const dir = isBackflip ? 'BACKFLIP' : 'FRONTFLIP';
			out.label = flips > 1 ? `${flips}× ${dir} +${earned}` : `${dir} +${earned}`;
			out.color = '#e8cb80';
			return;
		}
		if (airtimeSec >= AIR_TIME_MIN_SEC && cleanLanding) {
			const earned = Math.min(800, Math.round(airtimeSec * AIR_TIME_COINS_PER_SEC));
			this.airCoins += earned;
			out.coins += earned;
			out.label = `AIR TIME +${earned}`;
			out.color = '#9ec79b';
		}
	}

	public stepWheelie(
		rearGrounded: boolean,
		frontGrounded: boolean,
		chassisAngle: number,
		vx: number,
		dt: number,
		out: StuntLandingResult
	): void {
		resetStuntLandingResult(out);
		const isWheelie = rearGrounded && !frontGrounded && vx > 95 && chassisAngle < -0.14;
		if (isWheelie) {
			this.wheelieTimer += dt;
			if (this.wheelieTimer > this.bestWheelieSec) this.bestWheelieSec = this.wheelieTimer;
			return;
		}
		if (this.wheelieTimer >= WHEELIE_MIN_SEC) {
			const earned = Math.min(600, Math.round(this.wheelieTimer * WHEELIE_COINS_PER_SEC));
			this.wheelieCoins += earned;
			out.coins = earned;
			out.label = `WHEELIE +${earned}`;
			out.color = '#db8c5a';
		}
		this.wheelieTimer = 0;
	}

	public checkDistanceMilestones(meters: number, out: StuntLandingResult): void {
		resetStuntLandingResult(out);
		if (
			this.bestDistanceTarget > 0 &&
			!this.bestDistanceCrossed &&
			meters > this.bestDistanceTarget
		) {
			this.bestDistanceCrossed = true;
			const bonus = 150;
			this.milestoneCoins += bonus;
			out.coins += bonus;
			out.isBestDistance = true;
			out.label = `NEW BEST ${Math.floor(meters)}m +${bonus}`;
			out.color = '#e8cb80';
			return;
		}
		while (
			this.nextMilestoneIdx < MILESTONE_METERS.length &&
			meters >= MILESTONE_METERS[this.nextMilestoneIdx]
		) {
			const m = MILESTONE_METERS[this.nextMilestoneIdx];
			this.nextMilestoneIdx += 1;
			const bonus = Math.min(1000, 100 + Math.floor(m / 4));
			this.milestoneCoins += bonus;
			out.coins += bonus;
			out.isMilestone = true;
			out.label = `${m}m MILESTONE +${bonus}`;
			out.color = '#9ec79b';
			break;
		}
	}
}
