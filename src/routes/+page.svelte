<script lang="ts">
	import GameCanvas from '#lib/ui/GameCanvas.svelte';
</script>

<svelte:head>
	<title>Kerb Racing</title>
</svelte:head>

<main class="relative h-dvh w-dvw overflow-hidden">
	<GameCanvas />

	<header
		class="pointer-events-none absolute top-4 left-4 flex items-center gap-3 rounded-lg border border-white/10 bg-slate-950/70 px-3.5 py-2 backdrop-blur-md"
	>
		<span class="h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
		<div>
			<h1 class="text-xs font-bold tracking-[0.2em] text-slate-100 uppercase">Kerb Racing</h1>
			<p class="text-[11px] text-slate-400">Phase 1 · 3D Viewport Ready</p>
		</div>
	</header>
</main>
