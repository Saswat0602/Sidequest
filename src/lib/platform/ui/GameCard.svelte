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
</script>

<article
	data-testid={`game-card-${game.id}`}
	style={`--card-accent: ${game.theme.accent}; --card-accent-hover: ${game.theme.accentHover}; --card-accent-text: ${accentText};`}
	class="flex flex-col justify-between rounded-xl border border-[var(--ka-border)] bg-[var(--ka-surface)] p-5 text-[var(--ka-ink)] shadow-[0_1px_2px_rgba(20,20,19,0.05)] transition-colors hover:border-[var(--ka-border-strong)] sm:p-6"
>
	<div>
		<GameThumbnail {game} />

		<div class="mt-4 flex flex-wrap items-center justify-between gap-2">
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
			<div class="flex flex-wrap items-center gap-1.5">
				<span
					class="rounded-md border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--ka-ink-secondary)] uppercase"
				>
					{game.inputSupport.badge}
				</span>
				<span
					class="rounded-md border border-[var(--ka-sage-border)] bg-[var(--ka-sage-bg)] px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--ka-sage-ink)] uppercase"
				>
					{game.status === 'playable' ? 'Playable' : 'Coming Soon'}
				</span>
			</div>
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
		{#if metrics && (metrics.bestScore || metrics.stars > 0 || metrics.plays > 0)}
			<div
				data-testid={`game-metrics-${game.id}`}
				class="mb-3 flex flex-wrap items-center gap-2 text-xs"
			>
				{#if metrics.bestScore}
					<span
						class="rounded-md border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 font-mono font-semibold text-[var(--ka-ink)]"
					>
						Best {metrics.bestScore}
					</span>
				{/if}
				{#if metrics.stars > 0}
					<span
						class="rounded-md border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 font-mono font-semibold text-[var(--ka-ink)]"
					>
						★ {metrics.stars}
					</span>
				{/if}
				{#if metrics.plays > 0}
					<span
						class="rounded-md border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 font-mono text-[var(--ka-ink-secondary)]"
					>
						Lv {metrics.unlockedLevel} · {metrics.plays} runs
					</span>
				{/if}
			</div>
		{/if}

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
