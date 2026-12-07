<script lang="ts">
	import type { TelemetrySnapshot } from '#lib/game/session.js';
	import { CLUB_CIRCUIT } from '#lib/track/circuits/club-circuit.js';
	import GameCanvas from '#lib/ui/GameCanvas.svelte';

	let speedKmh = $state(0);
	let gear = $state(1);
	let rpmNormalized = $state(0);
	let surface = $state<TelemetrySnapshot['surface']>('asphalt');
	let onKerb = $state(false);

	function handleTelemetry(snapshot: TelemetrySnapshot): void {
		speedKmh = snapshot.speedKmh;
		gear = snapshot.gear;
		rpmNormalized = snapshot.rpmNormalized;
		surface = snapshot.surface;
		onKerb = snapshot.onKerb;
	}
</script>

<svelte:head>
	<title>Kerb Racing</title>
</svelte:head>

<main class="relative h-dvh w-dvw overflow-hidden">
	<GameCanvas track={CLUB_CIRCUIT} onTelemetry={handleTelemetry} />

	<header
		class="pointer-events-none absolute top-4 left-4 flex items-center gap-3 rounded-lg border border-white/10 bg-slate-950/75 px-3.5 py-2 backdrop-blur-md"
	>
		<span class="h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
		<div>
			<h1 class="text-xs font-bold tracking-[0.2em] text-slate-100 uppercase">Kerb Racing</h1>
			<p class="text-[11px] text-slate-400">Level 1 · {CLUB_CIRCUIT.name}</p>
		</div>
	</header>

	<aside
		class="pointer-events-none absolute right-4 bottom-4 flex min-w-44 flex-col gap-2 rounded-xl border border-white/10 bg-slate-950/80 p-3.5 text-slate-100 backdrop-blur-md"
		aria-label="Vehicle Telemetry"
	>
		<div class="flex items-baseline justify-between gap-4">
			<div>
				<span data-testid="speed-value" class="font-mono text-3xl font-bold tabular-nums">
					{speedKmh}
				</span>
				<span class="ml-1 text-xs font-medium text-slate-400">KM/H</span>
			</div>
			<span
				data-testid="gear-value"
				class="rounded bg-red-500/20 px-2 py-0.5 font-mono text-sm font-bold text-red-400"
			>
				G{gear}
			</span>
		</div>

		<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
			<div
				class="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500 transition-[width] duration-75"
				style={`width: ${Math.round(rpmNormalized * 100)}%`}
			></div>
		</div>

		<div class="flex items-center justify-between text-[11px] text-slate-400">
			<span class="uppercase">Surface</span>
			<span
				data-testid="surface-value"
				class={onKerb
					? 'font-semibold text-red-400 uppercase'
					: 'font-medium text-slate-200 uppercase'}
			>
				{surface.replace('_', ' ')}
			</span>
		</div>
	</aside>

	<footer
		class="pointer-events-none absolute bottom-4 left-4 hidden rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md sm:block"
	>
		<span class="font-semibold text-slate-100">Drive:</span> WASD / Arrows ·
		<span class="font-semibold text-slate-100">Handbrake:</span> Space ·
		<span class="font-semibold text-slate-100">Reset:</span> R
	</footer>
</main>
