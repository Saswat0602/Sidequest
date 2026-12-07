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
	class="flex flex-col justify-between rounded-xl border border-[#dcdcd6] bg-white p-6 text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.04)] transition-colors hover:border-[#b8b8b0]"
>
	<div>
		<div class="flex items-center justify-between gap-3">
			<span
				class="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#575753] uppercase"
			>
				<span
					class="inline-block h-2.5 w-1 rounded-xs"
					style={`background-color: ${game.accentColor};`}
				></span>
				{game.genre}
			</span>
			<span
				class="rounded-md border border-[#cfe0d7] bg-[#eef5f1] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#1f6e4a] uppercase"
			>
				{game.status === 'playable' ? 'Playable' : 'Coming Soon'}
			</span>
		</div>

		<h3 class="mt-3 text-2xl font-bold tracking-tight text-[#141413]">
			{game.title}
		</h3>
		<p class="mt-1.5 text-sm leading-relaxed text-[#575753]">{game.tagline}</p>

		<div class="mt-4 flex flex-wrap gap-1.5">
			{#each game.highlights as item (item)}
				<span
					class="rounded-md border border-[#e3e3dd] bg-[#f5f5f2] px-2.5 py-1 text-xs font-medium text-[#3f3f3b]"
				>
					{item}
				</span>
			{/each}
		</div>
	</div>

	<div class="mt-6 border-t border-[#ecece8] pt-4">
		{#if statsSummary}
			<p
				class="mb-4 rounded-lg border border-[#e3e3dd] bg-[#f5f5f2] px-3 py-2 font-mono text-xs font-medium text-[#141413]"
			>
				{statsSummary}
			</p>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-3">
			<span class="text-xs text-[#72726c]">{game.controlsSummary}</span>
			{#if game.status === 'playable'}
				<a
					href={resolve(game.route)}
					data-testid={`play-game-${game.id}`}
					class="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#b92b27] px-5 py-2 text-xs font-semibold tracking-wide text-white uppercase transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
				>
					Play {game.title} →
				</a>
			{/if}
		</div>
	</div>
</article>
