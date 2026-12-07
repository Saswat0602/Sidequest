<script lang="ts">
	import { FixedStepAccumulator } from '#lib/game/loop.js';
	import { createViewport } from '#lib/renderer/viewport.js';

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let initError = $state<string | null>(null);

	$effect(() => {
		if (!canvasEl) return;

		let rafId = 0;
		let active = true;
		let viewport: ReturnType<typeof createViewport> | null = null;

		try {
			viewport = createViewport(canvasEl);
		} catch (err) {
			initError = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D viewport.';
			return;
		}

		const accumulator = new FixedStepAccumulator();
		let lastTimeMs = performance.now();

		const frame = (nowMs: number): void => {
			if (!active || !viewport) return;
			const deltaSeconds = (nowMs - lastTimeMs) / 1000;
			lastTimeMs = nowMs;

			accumulator.advance(deltaSeconds, () => {
				// Phase 2 will step vehicle physics and AI simulation here.
			});

			viewport.render();
			rafId = requestAnimationFrame(frame);
		};

		viewport.render();
		rafId = requestAnimationFrame(frame);

		return () => {
			active = false;
			cancelAnimationFrame(rafId);
			viewport?.dispose();
		};
	});
</script>

<div class="relative h-dvh w-dvw overflow-hidden bg-slate-950 select-none">
	<canvas bind:this={canvasEl} class="block h-full w-full" aria-label="Kerb Racing 3D Viewport"
	></canvas>

	{#if initError}
		<div
			role="alert"
			class="absolute inset-0 flex items-center justify-center bg-slate-950/90 p-6 text-center text-slate-100"
		>
			<div class="max-w-md rounded-xl border border-red-500/40 bg-slate-900 p-6 shadow-2xl">
				<h2 class="text-lg font-semibold text-red-400">WebGL Unavailable</h2>
				<p class="mt-2 text-sm text-slate-300">{initError}</p>
			</div>
		</div>
	{/if}
</div>
