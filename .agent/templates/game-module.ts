import { platformAudio } from '#lib/platform/audio/audio-engine.js';
import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { FixedStepAccumulator } from '#lib/platform/loop.js';

/**
 * Starter imperative PlayableGame module template mounted cleanly by GameShell.svelte.
 * Replace `example-game` and fill physics/renderer steps without per-frame allocations.
 */
export function createExampleGame(): PlayableGame {
	const slug = 'example-game';
	const accumulator = new FixedStepAccumulator();

	let container: HTMLElement | null = null;
	let canvas: HTMLCanvasElement | null = null;
	let ctx: CanvasRenderingContext2D | null = null;
	let rafId = 0;
	let lastMs = 0;
	let running = false;
	let paused = false;

	const onVisibility = (): void => {
		if (document.hidden) paused = true;
		accumulator.reset();
	};

	const tick = (nowMs: number): void => {
		if (!running || !ctx || !canvas) return;
		const dt = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
		lastMs = nowMs;

		if (!paused) {
			accumulator.advance(dt, () => {
				// Fixed-timestep simulation step (pure math, zero allocations)
			});
		}

		ctx.clearRect(0, 0, canvas.width, canvas.height);
		rafId = requestAnimationFrame(tick);
	};

	return {
		slug,
		init(host: HTMLElement, _shellCtx: GameShellContext, onProgress?: (pct: number) => void) {
			container = host;
			canvas = document.createElement('canvas');
			canvas.style.display = 'block';
			canvas.style.width = '100%';
			canvas.style.height = '100%';
			ctx = canvas.getContext('2d');
			host.appendChild(canvas);
			this.resize(host.clientWidth || 1280, host.clientHeight || 720);
			document.addEventListener('visibilitychange', onVisibility);
			onProgress?.(100);
			return Promise.resolve();
		},
		start() {
			if (running) return;
			running = true;
			paused = false;
			lastMs = performance.now();
			rafId = requestAnimationFrame(tick);
		},
		pause() {
			paused = true;
			platformAudio.setSlowMo(true);
		},
		resume() {
			paused = false;
			lastMs = performance.now();
			accumulator.reset();
			platformAudio.setSlowMo(false);
		},
		restart() {
			accumulator.reset();
		},
		resize(width: number, height: number) {
			if (!canvas || !ctx) return;
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.max(1, Math.floor(width * dpr));
			canvas.height = Math.max(1, Math.floor(height * dpr));
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		},
		destroy() {
			running = false;
			cancelAnimationFrame(rafId);
			document.removeEventListener('visibilitychange', onVisibility);
			platformAudio.releaseGame(slug);
			if (canvas && container?.contains(canvas)) {
				container.removeChild(canvas);
			}
			canvas = null;
			ctx = null;
			container = null;
		}
	};
}
