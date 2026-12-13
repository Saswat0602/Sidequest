<script lang="ts">
	import type { GameRenderMetrics } from '#lib/platform/engine/types.js';

	interface Props {
		enabled?: boolean;
		getMetrics?: (() => GameRenderMetrics | null) | undefined;
	}

	let { enabled = false, getMetrics }: Props = $props();

	let fps = $state(0);
	let frameMs = $state(0);
	let heapMb = $state<number | null>(null);
	let renderStats = $state<GameRenderMetrics | null>(null);

	$effect(() => {
		if (!enabled) return;
		const readMetrics = getMetrics;
		let active = true;
		let rafId = 0;
		let frames = 0;
		let lastSample = performance.now();
		let lastFrame = lastSample;
		renderStats = readMetrics?.() ?? null;

		const tick = (now: number): void => {
			if (!active) return;
			const delta = now - lastFrame;
			lastFrame = now;
			frames += 1;

			if (now - lastSample >= 500) {
				const elapsed = now - lastSample;
				fps = Math.round((frames * 1000) / elapsed);
				frameMs = Math.round(delta * 10) / 10;
				const perfWithMem = performance as unknown as {
					memory?: { usedJSHeapSize: number };
				};
				heapMb = perfWithMem.memory
					? Math.round((perfWithMem.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10
					: null;
				renderStats = readMetrics?.() ?? null;
				frames = 0;
				lastSample = now;
			}
			rafId = requestAnimationFrame(tick);
		};

		rafId = requestAnimationFrame(tick);
		return () => {
			active = false;
			cancelAnimationFrame(rafId);
		};
	});
</script>

{#if enabled}
	<aside
		data-testid="perf-monitor"
		aria-label="Runtime performance telemetry"
		class="pointer-events-none fixed bottom-3 left-3 z-40 rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ka-hud-ink)] shadow backdrop-blur-md"
	>
		<div class="flex items-center gap-2.5">
			<span>{fps} FPS</span>
			<span class="text-[var(--ka-hud-secondary)]">{frameMs.toFixed(1)} ms</span>
			{#if heapMb !== null}
				<span>{heapMb} MB</span>
			{/if}
			{#if renderStats}
				<span class="text-[var(--ka-hud-secondary)]">
					DC:{renderStats.drawCalls} G:{renderStats.geometries} T:{renderStats.textures}
				</span>
			{/if}
		</div>
	</aside>
{/if}
