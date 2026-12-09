export const FIXED_DT = 1 / 60;
/** Cap per-frame delta at 50 ms (3 physics steps max) so tab switches never explode physics. */
export const MAX_FRAME_DT = 0.05;

export interface FixedStepResult {
	steps: number;
	alpha: number;
	clampedDt: number;
	totalSteps: number;
}

/**
 * Deterministic fixed-timestep accumulator for 60 Hz simulation stepping.
 * Pure TypeScript with zero browser, DOM, or renderer dependencies.
 */
export class FixedStepAccumulator {
	private accumulator = 0;
	private stepCount = 0;
	private readonly fixedDt: number;
	private readonly maxFrameDt: number;

	constructor(fixedDt = FIXED_DT, maxFrameDt = MAX_FRAME_DT) {
		if (!(fixedDt > 0) || !Number.isFinite(fixedDt)) {
			throw new RangeError('fixedDt must be a positive finite number');
		}
		if (!(maxFrameDt >= fixedDt) || !Number.isFinite(maxFrameDt)) {
			throw new RangeError('maxFrameDt must be finite and >= fixedDt');
		}
		this.fixedDt = fixedDt;
		this.maxFrameDt = maxFrameDt;
	}

	/**
	 * Advances the accumulator by frameDeltaSeconds and invokes onStep for each
	 * discrete fixed timestep. Large spikes are clamped to maxFrameDt.
	 */
	advance(
		frameDeltaSeconds: number,
		onStep: (dt: number, stepIndex: number) => void
	): FixedStepResult {
		const validDt =
			Number.isFinite(frameDeltaSeconds) && frameDeltaSeconds > 0 ? frameDeltaSeconds : 0;
		const clampedDt = validDt > this.maxFrameDt ? this.maxFrameDt : validDt;
		this.accumulator += clampedDt;

		let steps = 0;
		const epsilon = this.fixedDt * 1e-6;
		while (this.accumulator + epsilon >= this.fixedDt) {
			this.accumulator -= this.fixedDt;
			if (this.accumulator < 0) {
				this.accumulator = 0;
			}
			this.stepCount += 1;
			steps += 1;
			onStep(this.fixedDt, this.stepCount);
		}

		return {
			steps,
			alpha: this.accumulator / this.fixedDt,
			clampedDt,
			totalSteps: this.stepCount
		};
	}

	get totalSteps(): number {
		return this.stepCount;
	}

	reset(): void {
		this.accumulator = 0;
		this.stepCount = 0;
	}
}
