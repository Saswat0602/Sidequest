import type { GameShellContext, PlayableGame } from '#lib/platform/engine/types.js';
import { startDeterministicLoop, type LoopHandle } from './fixed-loop.js';

/**
 * Starter imperative PlayableGame module template mounted cleanly by GameShell.svelte.
 * Copy alongside fixed-loop.ts. Connect the host's control bridge and paused UI
 * to game state, and let GameShell own game audio preload and release.
 */
export function createExampleGame(): PlayableGame {
	const slug = 'example-game';
	let canvas: HTMLCanvasElement | null = null;
	let ctx: CanvasRenderingContext2D | null = null;
	let loop: LoopHandle | null = null;
	let inputListeners: AbortController | null = null;
	const cancelPlayDefault = (event: Event): void => event.preventDefault();

	return {
		slug,
		init(host: HTMLElement, _shellCtx: GameShellContext, onProgress?: (pct: number) => void) {
			canvas = document.createElement('canvas');
			canvas.style.display = 'block';
			canvas.style.width = '100%';
			canvas.style.height = '100%';
			canvas.style.touchAction = 'none';
			canvas.style.userSelect = 'none';
			ctx = canvas.getContext('2d');
			if (!ctx) return Promise.reject(new Error('Unable to initialize the 2D canvas.'));
			inputListeners = new AbortController();
			const { signal } = inputListeners;
			canvas.addEventListener('wheel', cancelPlayDefault, { passive: false, signal });
			canvas.addEventListener('contextmenu', cancelPlayDefault, { signal });
			host.appendChild(canvas);
			this.resize(host.clientWidth || 1280, host.clientHeight || 720);
			onProgress?.(100);
			return Promise.resolve();
		},
		start() {
			if (!ctx || !canvas || loop) return;
			loop = startDeterministicLoop({
				update: () => {
					// Advance plain TypeScript simulation state.
				},
				render: () => {
					if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
				},
				onBlurPause: () => {
					// Clear held inputs and update the host's paused state.
				}
			});
		},
		pause() {
			loop?.pause();
		},
		resume() {
			loop?.resume();
		},
		restart() {
			loop?.pause();
			// Reset the simulation state before resuming.
			loop?.resume();
		},
		resize(width: number, height: number) {
			if (!canvas || !ctx) return;
			// Use coarse input as a quality hint only. Touch UI needs a real touch event.
			const maxDpr = window.matchMedia('(any-pointer: coarse)').matches ? 1.5 : 2;
			const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
			canvas.width = Math.max(1, Math.floor(width * dpr));
			canvas.height = Math.max(1, Math.floor(height * dpr));
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		},
		destroy() {
			loop?.destroy();
			loop = null;
			inputListeners?.abort();
			inputListeners = null;
			canvas?.remove();
			canvas = null;
			ctx = null;
		}
	};
}
