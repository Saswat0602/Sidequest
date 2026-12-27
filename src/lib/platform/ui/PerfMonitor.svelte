<script lang="ts">
	import { readRuntimeResources } from '#lib/platform/engine/runtime-resources.js';
	import type { GameRenderMetrics } from '#lib/platform/engine/types.js';

	interface Props {
		enabled?: boolean;
		getMetrics?: (() => GameRenderMetrics | null) | undefined;
	}

	let { enabled = false, getMetrics }: Props = $props();

	let fps = $state(0);
	let p50 = $state(0);
	let p95 = $state(0);
	let p99 = $state(0);
	let resources = $state.raw(readRuntimeResources());
	let heapMb = $state<number | null>(null);
	let renderStats = $state<GameRenderMetrics | null>(null);

	$effect(() => {
		if (!enabled) return;
		const readMetrics = getMetrics;
		let active = true;
		let rafId = 0;
		let frames = 0;
		const intervals = new Float32Array(300);
		const sorted = new Float32Array(intervals.length);
		let sampled = 0;
		let lastSample = performance.now();
		let lastFrame = lastSample;
		renderStats = readMetrics?.() ?? null;

		const tick = (now: number): void => {
			if (!active) return;
			const delta = now - lastFrame;
			lastFrame = now;
			frames += 1;
			intervals[sampled % intervals.length] = delta;
			sampled++;

			if (now - lastSample >= 500) {
				const elapsed = now - lastSample;
				fps = Math.round((frames * 1000) / elapsed);
				const size = Math.min(sampled, intervals.length);
				sorted.set(intervals);
				sorted.fill(Infinity, size);
				sorted.sort();
				p50 = sorted[Math.ceil(size * 0.5) - 1];
				p95 = sorted[Math.ceil(size * 0.95) - 1];
				p99 = sorted[Math.ceil(size * 0.99) - 1];
				resources = readRuntimeResources();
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
		class="pointer-events-none fixed bottom-16 left-3 z-40 max-w-[calc(100vw-24px)] rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2.5 py-1.5 font-mono text-[11px] text-(--ka-hud-ink) shadow backdrop-blur-md"
	>
		<div class="flex flex-wrap items-center gap-2.5">
			<span>{fps} FPS</span>
			<span class="text-(--ka-hud-secondary)">
				p50 {p50.toFixed(1)} · p95 {p95.toFixed(1)} · p99 {p99.toFixed(1)} ms
			</span>
			{#if heapMb !== null}
				<span>{heapMb} MB</span>
			{/if}
			{#if renderStats}
				<span class="text-(--ka-hud-secondary)">
					DC:{renderStats.drawCalls} G:{renderStats.geometries} T:{renderStats.textures}
				</span>
			{:else if resources.renderers}
				<span>
					GL {resources.contexts} · Sources {resources.textureSources} · Worlds {resources.worlds}
				</span>
			{/if}
		</div>
	</aside>
{/if}
