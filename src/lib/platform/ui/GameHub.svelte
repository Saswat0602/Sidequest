<script lang="ts">
	import { onMount } from 'svelte';
	import { loadCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import { GAME_CATALOG } from '#lib/platform/game-catalog.js';
	import GameCard from '#lib/platform/ui/GameCard.svelte';

	let kerbStatsSummary = $state<string | null>(null);

	onMount(() => {
		const save = loadCareerSave(window.localStorage, TRACK_CATALOG);
		let medals = 0;
		let totalLaps = 0;
		for (const track of TRACK_CATALOG) {
			const rec = save.records[track.id];
			if (!rec) continue;
			if (rec.medal !== 'none') medals += 1;
			totalLaps += rec.completedLaps;
		}
		kerbStatsSummary =
			totalLaps > 0
				? `Career: ${medals}/${TRACK_CATALOG.length} Circuit Medals · ${totalLaps} Laps Driven`
				: 'Career Ready: 4 Circuits · Level 1 Open';
	});
</script>

<div
	data-testid="game-hub"
	class="relative min-h-dvh w-full overflow-x-hidden bg-[radial-gradient(circle_at_top,_#1e293b_0%,_#090f1c_55%,_#050811_100%)] text-slate-100"
>
	<div class="mx-auto flex max-w-6xl flex-col px-4 py-8 sm:px-8 sm:py-12">
		<header class="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
			<div>
				<div class="flex items-center gap-2.5">
					<span class="h-3 w-3 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.9)]"
					></span>
					<span class="text-xs font-bold tracking-[0.25em] text-red-400 uppercase">
						Multi-Game Platform
					</span>
				</div>
				<h1 class="mt-2 text-3xl font-black tracking-tight text-white uppercase sm:text-5xl">
					Kerb Arcade
				</h1>
				<p class="mt-2 max-w-xl text-sm text-slate-300">
					Choose a game below to launch straight into the action. Each game runs in its own isolated
					engine and progression module.
				</p>
			</div>

			<div
				class="rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300"
			>
				<span class="font-bold text-white">{GAME_CATALOG.length}</span> Playable Game · Extensible Hub
			</div>
		</header>

		<section class="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2" aria-label="Available Games">
			{#each GAME_CATALOG as game (game.id)}
				<GameCard {game} statsSummary={game.id === 'kerb-racing' ? kerbStatsSummary : null} />
			{/each}

			<!-- Extensible slot indicator for future games -->
			<div
				class="flex flex-col justify-center rounded-2xl border border-dashed border-white/15 bg-slate-950/40 p-6 text-slate-400"
			>
				<span class="text-[11px] font-bold tracking-[0.2em] text-slate-500 uppercase">
					Next Slot Ready
				</span>
				<h2 class="mt-2 text-xl font-bold text-slate-200">Future Games</h2>
				<p class="mt-1 text-xs leading-relaxed text-slate-400">
					Register new games in <code class="text-slate-300">src/lib/platform/game-catalog.ts</code>
					with their own isolated module under
					<code class="text-slate-300">src/lib/games/&lt;slug&gt;/</code>.
				</p>
			</div>
		</section>
	</div>
</div>
