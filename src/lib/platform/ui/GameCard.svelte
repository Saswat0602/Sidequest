<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import GameThumbnail from '#lib/platform/ui/GameThumbnail.svelte';

	interface Props {
		game: GameManifest;
		statsSummary?: string | null;
		metrics?: UnifiedGameMetrics | null;
		onLaunch?: (game: GameManifest, event: MouseEvent) => void;
	}

	let { game, statsSummary = null, metrics = null, onLaunch }: Props = $props();

	const accentText = $derived(
		themeState.mode === 'night' ? game.theme.accentTextNight : game.theme.accentTextDay
	);

	const hasMetrics = $derived(
		Boolean(metrics && (metrics.bestScore || metrics.stars > 0 || metrics.plays > 0))
	);
</script>

<article
	data-testid={`game-card-${game.id}`}
	style={`--card-accent: ${game.theme.accent}; --card-accent-hover: ${game.theme.accentHover}; --card-accent-text: ${accentText};`}
	class="group flex flex-col justify-between rounded-xl border border-[var(--ka-border)] bg-[var(--ka-surface)] p-5 text-[var(--ka-ink)] shadow-[0_1px_2px_rgba(20,20,19,0.04)] transition-colors hover:border-[var(--ka-border-strong)]"
>
	<div>
		<GameThumbnail {game} />

		<div class="mt-4 flex items-center gap-2">
			<span
				class="inline-block h-2.5 w-1 rounded-xs"
				style="background-color: var(--card-accent);"
				aria-hidden="true"
			></span>
			<span
				class="text-[11px] font-semibold tracking-[0.14em] uppercase"
				style="color: var(--card-accent-text);"
			>
				{game.genre}
			</span>
		</div>

		<h2 class="mt-2 text-xl font-bold tracking-tight text-[var(--ka-ink)]">
			{game.title}
		</h2>
		<p class="mt-1.5 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
			{game.tagline}
		</p>
	</div>

	<div class="mt-5 space-y-3 border-t border-[var(--ka-border)] pt-4">
		{#if hasMetrics && metrics}
			<div
				data-testid={`game-metrics-${game.id}`}
				class="flex h-5 items-center gap-x-3 overflow-hidden font-mono text-xs leading-5 whitespace-nowrap text-[var(--ka-ink-secondary)]"
			>
				{#if metrics.bestScore}
					<span class="font-semibold text-[var(--ka-ink)]">Best {metrics.bestScore}</span>
				{/if}
				{#if metrics.stars > 0}
					<span>★ {metrics.stars}</span>
				{/if}
				{#if metrics.plays > 0}
					<span>{metrics.plays} runs</span>
				{/if}
			</div>
		{:else if statsSummary}
			<p class="h-5 truncate font-mono text-xs leading-5 text-[var(--ka-ink-secondary)]">
				{statsSummary}
			</p>
		{:else}
			<div
				data-testid={`game-metrics-empty-${game.id}`}
				aria-hidden="true"
				class="h-5 select-none"
			></div>
		{/if}

		{#if game.status === 'playable'}
			<a
				href={resolve('/games/[slug]', { slug: game.slug })}
				data-testid={`play-game-${game.id}`}
				onclick={(e) => onLaunch?.(game, e)}
				class="inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-[var(--card-accent)] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[var(--card-accent-hover)] focus-visible:ring-2 focus-visible:ring-[var(--card-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ka-surface)] focus-visible:outline-none"
			>
				Play {game.title} →
			</a>
		{/if}
	</div>
</article>
