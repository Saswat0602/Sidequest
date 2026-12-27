import { FIXED_DT, MAX_FRAME_DT } from '#lib/games/space-waves/game/constants.js';

/**
 * Pure 240 Hz fixed-timestep accumulator (zero DOM/RAF imports for headless Vitest determinism).
 */
export class WaveFixedAccumulator {
	private accumulator = 0;
	private simTimeSec = 0;

	reset(startTimeSec = 0): void {
		this.accumulator = 0;
		this.simTimeSec = startTimeSec;
	}

	getSimTimeSec(): number {
		return this.simTimeSec;
	}

	/**
	 * Advances simulation by clamped `rawFrameDt` in fixed `1/240s` steps.
	 * Returns interpolation `alpha` in `[0, 1)`.
	 */
	advance(rawFrameDt: number, onFixedTick: (simTimeSec: number, dt: number) => void): number {
		let clamped = rawFrameDt;
		if (clamped < 0) clamped = 0;
		else if (clamped > MAX_FRAME_DT) clamped = MAX_FRAME_DT;
		this.accumulator += clamped;

		while (this.accumulator + 1e-9 >= FIXED_DT) {
			this.simTimeSec += FIXED_DT;
			onFixedTick(this.simTimeSec, FIXED_DT);
			this.accumulator -= FIXED_DT;
		}
		if (this.accumulator < 0) this.accumulator = 0;
		return this.accumulator / FIXED_DT;
	}
}
