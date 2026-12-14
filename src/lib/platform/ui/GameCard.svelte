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
	class="group flex flex-col justify-between rounded-xl border border-(--ka-border) bg-(--ka-surface) p-3.5 text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
>
	<div>
		<div class="overflow-hidden rounded-lg">
			<div class="transition-transform duration-300 group-hover:scale-[1.02]">
				<GameThumbnail {game} />
			</div>
		</div>

		<div class="mt-3 flex items-center justify-between gap-2">
			<span
				class="truncate text-[10px] font-semibold tracking-[0.12em] uppercase"
				style="color: var(--card-accent-text);"
			>
				{game.genre}
			</span>
		</div>

		<h2 class="mt-1 text-base font-bold tracking-tight text-(--ka-ink)">
			{game.title}
		</h2>
		<p class="mt-1 line-clamp-2 min-h-8 text-xs leading-relaxed text-(--ka-ink-secondary)">
			{game.tagline}
		</p>
	</div>

	<div class="mt-3 space-y-2.5 border-t border-(--ka-border) pt-2.5">
		{#if hasMetrics && metrics}
			<div
				data-testid={`game-metrics-${game.id}`}
				class="flex h-5 items-center gap-x-2.5 overflow-hidden font-mono text-[11px] leading-5 whitespace-nowrap text-(--ka-ink-secondary)"
			>
				{#if metrics.bestScore}
					<span class="font-semibold text-(--ka-ink)">Best {metrics.bestScore}</span>
				{/if}
				{#if metrics.stars > 0}
					<span>★ {metrics.stars}</span>
				{/if}
				{#if metrics.plays > 0}
					<span>{metrics.plays} runs</span>
				{/if}
			</div>
		{:else if statsSummary}
			<p class="h-5 truncate font-mono text-[11px] leading-5 text-(--ka-ink-secondary)">
				{statsSummary}
			</p>
		{:else}
			<div
				data-testid={`game-metrics-empty-${game.id}`}
				class="h-5 truncate text-[11px] leading-5 text-(--ka-ink-muted) select-none"
			>
				Ready to play
			</div>
		{/if}

		{#if game.status === 'playable'}
			<a
				href={resolve('/games/[slug]', { slug: game.slug })}
				data-testid={`play-game-${game.id}`}
				onclick={(e) => onLaunch?.(game, e)}
				class="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-(--card-accent) px-3.5 text-xs font-semibold text-white transition-colors hover:bg-(--card-accent-hover) focus-visible:ring-2 focus-visible:ring-(--card-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ka-surface) focus-visible:outline-none"
			>
				<span>Play {game.title}</span>
				<svg
					viewBox="0 0 20 20"
					class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
					fill="none"
					aria-hidden="true"
				>
					<path
						d="M4.5 10h11m0 0-4-4m4 4-4 4"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			</a>
		{/if}
	</div>
</article>
