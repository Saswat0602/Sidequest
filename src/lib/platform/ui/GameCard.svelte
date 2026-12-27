<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import { formatInputModeChips, formatRunCount } from '#lib/platform/hub/hub-model.js';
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

	const modeChips = $derived(formatInputModeChips(game));

	const CHIP_META = {
		'2p': {
			label: '2P',
			title: '2-Player local versus',
			d: 'M5.5 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm5.5 1a1.6 1.6 0 1 0 0-3.2M2 13c.4-2 1.8-3 3.5-3s3.1 1 3.5 3m.7 0c.3-1.3 1.1-2 2.3-2s1.7.7 2 2'
		},
		touch: {
			label: 'Touch',
			title: 'Mobile & touch friendly',
			d: 'M5.2 2h5.6a1.2 1.2 0 0 1 1.2 1.2v9.6a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 12.8V3.2A1.2 1.2 0 0 1 5.2 2ZM8 11.6h.01'
		},
		gamepad: {
			label: 'Pad',
			title: 'Gamepad supported',
			d: 'M3.2 6h9.6a2 2 0 0 1 2 2.3l-.5 3a1.4 1.4 0 0 1-2.5.7L10.3 10.6H5.7l-1.5 1.4a1.4 1.4 0 0 1-2.5-.7l-.5-3A2 2 0 0 1 3.2 6Z'
		},
		keys: {
			label: 'Keys',
			title: 'Keyboard controls',
			d: 'M2.8 4h10.4A1.3 1.3 0 0 1 14.5 5.3v5.4a1.3 1.3 0 0 1-1.3 1.3H2.8a1.3 1.3 0 0 1-1.3-1.3V5.3A1.3 1.3 0 0 1 2.8 4ZM4.5 9.5h7'
		}
	} as const;

	const hasMetrics = $derived(
		Boolean(metrics && (metrics.bestScore || metrics.stars > 0 || metrics.plays > 0))
	);
</script>

<article
	data-testid={`game-card-${game.id}`}
	style={`--card-accent: ${game.theme.accent}; --card-accent-hover: ${game.theme.accentHover}; --card-accent-text: ${accentText};`}
	class="sq-game-card group flex flex-col justify-between overflow-hidden rounded-xl border border-(--ka-border) bg-(--ka-surface) text-(--ka-ink)"
>
	<div>
		<div class="relative overflow-hidden bg-(--ka-subtle)">
			<div class="transition-transform duration-300 motion-safe:group-hover:scale-[1.035]">
				<GameThumbnail {game} />
			</div>
			<div
				class="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/35 to-transparent"
				aria-hidden="true"
			></div>
			<div class="absolute top-2 right-2 flex items-center gap-1" aria-label="Supported modes">
				{#each modeChips as chip (chip)}
					{@const meta = CHIP_META[chip]}
					<span
						class="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#121211]/75 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-[#f4f4f1] backdrop-blur-sm"
						title={meta.title}
					>
						<svg viewBox="0 0 16 16" class="h-2.5 w-2.5" fill="none" aria-hidden="true">
							<path
								d={meta.d}
								stroke="currentColor"
								stroke-width="1.35"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
						<span>{meta.label}</span>
					</span>
				{/each}
			</div>
		</div>

		<div class="px-3.5 pt-3">
			<p
				class="truncate text-[10px] font-semibold tracking-[0.12em] uppercase"
				style="color: var(--card-accent-text);"
			>
				{game.genre}
			</p>
			<h2 class="mt-1 text-base font-bold tracking-tight text-(--ka-ink)">
				{game.title}
			</h2>
			<p class="mt-1 line-clamp-2 min-h-8 text-xs leading-relaxed text-(--ka-ink-secondary)">
				{game.tagline}
			</p>
		</div>
	</div>

	<div class="space-y-2.5 px-3.5 pt-2.5 pb-3.5">
		<div class="border-t border-(--ka-border) pt-2">
			{#if hasMetrics && metrics}
				<div
					data-testid={`game-metrics-${game.id}`}
					class="flex h-5 items-center justify-between gap-2 overflow-hidden font-mono text-[11px] leading-5 whitespace-nowrap text-(--ka-ink-secondary)"
				>
					<span class="truncate">
						{#if metrics.bestScore}
							<span class="font-semibold text-(--ka-ink) tabular-nums">
								Best {metrics.bestScore}
							</span>
						{:else}
							<span class="text-(--ka-ink-muted)">Ready to play</span>
						{/if}
					</span>
					<span class="flex shrink-0 items-center gap-2 tabular-nums">
						{#if metrics.stars > 0}
							<span class="inline-flex items-center gap-0.5 text-(--ka-medal-gold-ink)">
								<svg viewBox="0 0 16 16" class="h-3 w-3 fill-current" aria-hidden="true">
									<path
										d="m8 1.5 1.9 4 4.4.6-3.2 3.1.8 4.4L8 11.5l-3.9 2.1.8-4.4-3.2-3.1 4.4-.6L8 1.5Z"
									/>
								</svg>
								{metrics.stars}
							</span>
						{/if}
						{#if metrics.plays > 0}
							<span>{formatRunCount(metrics.plays)}</span>
						{/if}
					</span>
				</div>
			{:else if statsSummary}
				<p class="h-5 truncate font-mono text-[11px] leading-5 text-(--ka-ink-secondary)">
					{statsSummary}
				</p>
			{:else}
				<div
					data-testid={`game-metrics-empty-${game.id}`}
					class="flex h-5 items-center justify-between text-[11px] leading-5 text-(--ka-ink-muted) select-none"
				>
					<span>Ready to play</span>
					<span class="font-mono text-[10px] tracking-wide uppercase">New</span>
				</div>
			{/if}
		</div>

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
					class="h-3.5 w-3.5 transition-transform motion-safe:group-hover:translate-x-0.5"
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

<style>
	.sq-game-card {
		transition:
			transform 0.2s ease,
			border-color 0.2s ease,
			box-shadow 0.2s ease;
	}
	.sq-game-card:hover {
		border-color: color-mix(in srgb, var(--card-accent) 55%, var(--ka-border-strong));
		box-shadow: 0 14px 30px -18px color-mix(in srgb, var(--card-accent) 45%, transparent);
	}
	@media (prefers-reduced-motion: no-preference) {
		.sq-game-card:hover {
			transform: translateY(-2px);
		}
	}
</style>
