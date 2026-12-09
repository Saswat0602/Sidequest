/**
 * Reusable zero-allocation hitstop (impact freeze) controller for action/physics 2D games.
 * Typical heavy impact freeze sits between 0.03s and 0.05s (30–50ms).
 */
export class HitstopTimer {
	private remaining = 0;

	/** Triggers at least `durationSeconds` of impact freeze (clamped 0..0.12s). */
	trigger(durationSeconds = 0.04): void {
		if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return;
		const clamped = durationSeconds > 0.12 ? 0.12 : durationSeconds;
		if (clamped > this.remaining) {
			this.remaining = clamped;
		}
	}

	/** Advances the timer; returns true while gameplay simulation should hold for impact feel. */
	consume(frameDtSeconds: number): boolean {
		if (this.remaining <= 0) return false;
		const dt = Number.isFinite(frameDtSeconds) && frameDtSeconds > 0 ? frameDtSeconds : 0;
		this.remaining -= dt;
		if (this.remaining < 0) this.remaining = 0;
		return this.remaining > 0;
	}

	reset(): void {
		this.remaining = 0;
	}
}

/**
 * Reusable zero-allocation 2D camera/screen shake decay controller.
 * Honors user preferences and `prefers-reduced-motion`.
 */
export class DecayShake2D {
	private amplitude = 0;
	private phase = 0;
	offsetX = 0;
	offsetY = 0;

	trigger(intensity = 5): void {
		if (!Number.isFinite(intensity) || intensity <= 0) return;
		const clamped = intensity > 18 ? 18 : intensity;
		if (clamped > this.amplitude) {
			this.amplitude = clamped;
		}
	}

	step(frameDtSeconds: number, enabled: boolean): void {
		if (!enabled || this.amplitude <= 0.08) {
			this.amplitude = 0;
			this.offsetX = 0;
			this.offsetY = 0;
			return;
		}
		const dt = Number.isFinite(frameDtSeconds) && frameDtSeconds > 0 ? frameDtSeconds : 0;
		this.amplitude *= Math.exp(-16 * dt);
		this.phase += dt * 62;
		this.offsetX = Math.sin(this.phase) * this.amplitude;
		this.offsetY = Math.cos(this.phase * 1.37) * this.amplitude * 0.72;
	}

	reset(): void {
		this.amplitude = 0;
		this.phase = 0;
		this.offsetX = 0;
		this.offsetY = 0;
	}
}
