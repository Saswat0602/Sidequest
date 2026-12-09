import { FixedStepAccumulator } from '#lib/platform/loop.js';

export interface LoopHooks {
	readonly update: (dt: number) => void;
	readonly render: (alpha: number, frameDt: number) => void;
	readonly onBlurPause?: () => void;
}

/**
 * Copy-paste deterministic game loop template using Side Quest FixedStepAccumulator.
 * Automatically handles visibilitychange/blur pausing and clean RAF teardown.
 */
export function startDeterministicLoop(hooks: LoopHooks): () => void {
	const accumulator = new FixedStepAccumulator();
	let rafId = 0;
	let active = true;
	let paused = false;
	let lastMs = performance.now();

	const pauseOnBlur = (): void => {
		paused = true;
		accumulator.reset();
		hooks.onBlurPause?.();
	};

	const onVisibility = (): void => {
		if (document.hidden) {
			pauseOnBlur();
		} else {
			lastMs = performance.now();
			paused = false;
		}
	};

	const frame = (nowMs: number): void => {
		if (!active) return;
		const frameDt = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
		lastMs = nowMs;

		if (!paused) {
			const result = accumulator.advance(frameDt, hooks.update);
			hooks.render(result.alpha, frameDt);
		}
		rafId = requestAnimationFrame(frame);
	};

	window.addEventListener('blur', pauseOnBlur);
	document.addEventListener('visibilitychange', onVisibility);
	rafId = requestAnimationFrame(frame);

	return () => {
		active = false;
		cancelAnimationFrame(rafId);
		window.removeEventListener('blur', pauseOnBlur);
		document.removeEventListener('visibilitychange', onVisibility);
	};
}
