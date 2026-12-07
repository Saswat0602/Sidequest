<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameManifest } from '#lib/platform/game-catalog.js';

	interface Props {
		game: GameManifest;
		statsSummary?: string | null;
	}

	let { game, statsSummary = null }: Props = $props();
</script>

<article
	data-testid={`game-card-${game.id}`}
	class="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-slate-900/80 p-6 text-slate-100 shadow-xl backdrop-blur-xl transition hover:border-white/30"
>
	<div>
		<div class="flex items-center justify-between gap-2">
			<span
				class="flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-slate-300 uppercase"
			>
				<span
					class="h-2.5 w-2.5 rounded-full"
					style={`background-color: ${game.accentColor}; box-shadow: 0 0 10px ${game.accentColor};`}
				></span>
				{game.genre}
			</span>
			<span
				class="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300 uppercase"
			>
				{game.status === 'playable' ? 'Playable' : 'Coming Soon'}
			</span>
		</div>

		<h2 class="mt-3 text-2xl font-black tracking-tight text-white uppercase">
			{game.title}
		</h2>
		<p class="mt-1.5 text-sm leading-relaxed text-slate-300">{game.tagline}</p>

		<div class="mt-4 flex flex-wrap gap-1.5">
			{#each game.highlights as item (item)}
				<span
					class="rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300"
				>
					{item}
				</span>
			{/each}
		</div>
	</div>

	<div class="mt-6 border-t border-white/10 pt-4">
		{#if statsSummary}
			<p class="mb-3 font-mono text-xs text-amber-300">{statsSummary}</p>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-3">
			<span class="text-[11px] text-slate-400">{game.controlsSummary}</span>
			{#if game.status === 'playable'}
				<a
					href={resolve(game.route)}
					data-testid={`play-game-${game.id}`}
					class="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold tracking-wider text-white uppercase shadow-lg shadow-red-600/25 transition hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
				>
					Play {game.title} →
				</a>
			{/if}
		</div>
	</div>
</article>
