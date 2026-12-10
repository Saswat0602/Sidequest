import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';

export interface LoopHooks {
	readonly update: (dt: number) => void;
	readonly render: (alpha: number, frameDt: number) => void;
	readonly onBlurPause?: () => void;
}

export interface LoopHandle {
	readonly pause: () => void;
	readonly resume: () => void;
	readonly destroy: () => void;
}

/**
 * Fixed-step loop with explicit resume after blur or hide.
 * onBlurPause lets the host clear inputs and show its paused UI.
 */
export function startDeterministicLoop(hooks: LoopHooks): LoopHandle {
	const accumulator = new FixedStepAccumulator();
	let rafId: number | null = null;
	let destroyed = false;
	let lastMs = 0;

	const pause = (): void => {
		if (rafId === null) return;
		cancelAnimationFrame(rafId);
		rafId = null;
		accumulator.reset();
	};

	const pauseOnBlur = (): void => {
		if (rafId === null) return;
		pause();
		hooks.onBlurPause?.();
	};

	const onVisibility = (): void => {
		if (document.hidden) pauseOnBlur();
	};

	const updateWhileActive = (dt: number): void => {
		if (rafId !== null) hooks.update(dt);
	};

	const frame = (nowMs: number): void => {
		if (rafId === null) return;
		rafId = requestAnimationFrame(frame);
		const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastMs) / 1000));
		lastMs = nowMs;
		const result = accumulator.advance(frameDt, updateWhileActive);
		if (rafId !== null) hooks.render(result.alpha, frameDt);
	};

	const resume = (): void => {
		if (destroyed || document.hidden || rafId !== null) return;
		lastMs = performance.now();
		rafId = requestAnimationFrame(frame);
	};

	window.addEventListener('blur', pauseOnBlur);
	document.addEventListener('visibilitychange', onVisibility);
	resume();

	const destroy = (): void => {
		destroyed = true;
		pause();
		window.removeEventListener('blur', pauseOnBlur);
		document.removeEventListener('visibilitychange', onVisibility);
	};

	return { pause, resume, destroy };
}
