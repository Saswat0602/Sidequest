<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import { themeState } from '#lib/platform/theme.svelte.js';

	interface Props {
		game: GameManifest;
		statsSummary?: string | null;
		onLaunch?: (game: GameManifest, event: MouseEvent) => void;
	}

	let { game, statsSummary = null, onLaunch }: Props = $props();

	const accentText = $derived(
		themeState.mode === 'night' ? game.theme.accentTextNight : game.theme.accentTextDay
	);
</script>

<article
	data-testid={`game-card-${game.id}`}
	style={`--card-accent: ${game.theme.accent}; --card-accent-hover: ${game.theme.accentHover}; --card-accent-text: ${accentText};`}
	class="flex flex-col justify-between rounded-xl border border-[var(--ka-border)] bg-[var(--ka-surface)] p-6 text-[var(--ka-ink)] shadow-[0_1px_2px_rgba(20,20,19,0.05)] transition-colors hover:border-[var(--ka-border-strong)]"
>
	<div>
		<div class="flex items-center justify-between gap-3">
			<span
				class="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] uppercase"
				style="color: var(--card-accent-text);"
			>
				<span
					class="inline-block h-2.5 w-1 rounded-xs"
					style="background-color: var(--card-accent);"
				></span>
				{game.genre}
			</span>
			<span
				class="rounded-md border border-[var(--ka-sage-border)] bg-[var(--ka-sage-bg)] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--ka-sage-ink)] uppercase"
			>
				{game.status === 'playable' ? 'Playable' : 'Coming Soon'}
			</span>
		</div>

		<h3 class="mt-3 text-2xl font-bold tracking-tight text-[var(--ka-ink)]">
			{game.title}
		</h3>
		<p class="mt-1.5 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">{game.tagline}</p>

		<div class="mt-4 flex flex-wrap gap-1.5">
			{#each game.highlights as item (item)}
				<span
					class="rounded-md border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--ka-ink)]"
				>
					{item}
				</span>
			{/each}
		</div>
	</div>

	<div class="mt-6 border-t border-[var(--ka-border)] pt-4">
		{#if statsSummary}
			<p
				class="mb-4 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-3 py-2 font-mono text-xs font-medium text-[var(--ka-ink)]"
			>
				{statsSummary}
			</p>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-3">
			<span class="text-xs text-[var(--ka-ink-muted)]">{game.controlsSummary}</span>
			{#if game.status === 'playable'}
				<a
					href={resolve(game.route)}
					data-testid={`play-game-${game.id}`}
					onclick={(e) => onLaunch?.(game, e)}
					class="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--card-accent)] px-5 py-2 text-xs font-semibold tracking-wide text-white uppercase transition-colors hover:bg-[var(--card-accent-hover)] focus-visible:ring-2 focus-visible:ring-[var(--card-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ka-surface)] focus-visible:outline-none"
				>
					Play {game.title} →
				</a>
			{/if}
		</div>
	</div>
</article>
