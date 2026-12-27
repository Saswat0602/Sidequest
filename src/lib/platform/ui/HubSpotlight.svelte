<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import {
		formatRunCount,
		formatUtcCountdown,
		getDailyQuestForDate,
		getShortGameLabel,
		getSpotlightGames,
		resolveGameMetrics,
		type PlayerHubStats
	} from '#lib/platform/hub/hub-model.js';
	import type { GameResumeSummaryItem } from '#lib/platform/leaderboard/types.js';
	import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import GameThumbnail from '#lib/platform/ui/GameThumbnail.svelte';

	interface Props {
		games: readonly GameManifest[];
		localMetrics: Readonly<Record<string, UnifiedGameMetrics>>;
		cloudSummaries: Readonly<Record<string, GameResumeSummaryItem>>;
		playerStats: PlayerHubStats;
		signedIn: boolean;
		globalPoints: number;
		onLaunchGame: (game: GameManifest, event?: MouseEvent) => void;
		onOpenSignIn: () => void;
		onScrollToLeaderboards: () => void;
		onSurpriseMe: () => void;
	}

	let {
		games,
		localMetrics,
		cloudSummaries,
		playerStats,
		signedIn,
		globalPoints,
		onLaunchGame,
		onOpenSignIn,
		onScrollToLeaderboards,
		onSurpriseMe
	}: Props = $props();

	const spotlightGames = $derived(getSpotlightGames(games));
	let spotlightIndex = $state(0);

	const activeSpotlight = $derived(spotlightGames[spotlightIndex] ?? games[0] ?? null);
	const spotMetrics = $derived(
		activeSpotlight ? resolveGameMetrics(activeSpotlight.slug, localMetrics, cloudSummaries) : null
	);
	const spotAccentText = $derived(
		activeSpotlight
			? themeState.mode === 'night'
				? activeSpotlight.theme.accentTextNight
				: activeSpotlight.theme.accentTextDay
			: ''
	);

	let nowMs = $state(Date.now());
	const dailyQuest = $derived(getDailyQuestForDate(games, new Date(nowMs)));
	const questMetrics = $derived(
		dailyQuest ? resolveGameMetrics(dailyQuest.game.slug, localMetrics, cloudSummaries) : null
	);
	const questCountdown = $derived(
		dailyQuest ? formatUtcCountdown(dailyQuest.resetsAtMs - nowMs) : '00:00:00'
	);

	const hasAnyProgress = $derived(
		signedIn || playerStats.totalRuns > 0 || playerStats.gamesPlayed > 0
	);

	onMount(() => {
		const timer = setInterval(() => {
			nowMs = Date.now();
		}, 1000);
		return () => clearInterval(timer);
	});
</script>

{#if activeSpotlight}
	<section
		aria-label="Featured game and daily side quest"
		class="grid grid-cols-1 gap-4 lg:grid-cols-12"
	>
		<!-- Featured Spotlight Stage -->
		<div
			style={`--spot-accent: ${activeSpotlight.theme.accent}; --spot-accent-hover: ${activeSpotlight.theme.accentHover}; --spot-accent-text: ${spotAccentText}; background-image: radial-gradient(circle at 92% 8%, color-mix(in srgb, ${activeSpotlight.theme.accent} 16%, transparent) 0%, transparent 48%);`}
			class="relative flex min-h-66 flex-col justify-between overflow-hidden rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 sm:p-6 lg:col-span-8"
		>
			<!-- Spotlight Top Row -->
			<div class="relative z-10 flex flex-wrap items-center justify-between gap-2">
				<span
					class="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase"
					style="color: var(--spot-accent-text);"
				>
					Featured · {activeSpotlight.genre}
				</span>

				<div
					class="flex items-center gap-1 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-0.5"
					role="tablist"
					aria-label="Featured games"
				>
					{#each spotlightGames as game, idx (game.slug)}
						<button
							type="button"
							role="tab"
							aria-selected={idx === spotlightIndex}
							onclick={() => (spotlightIndex = idx)}
							class={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
								idx === spotlightIndex
									? 'bg-(--ka-surface) text-(--ka-ink)'
									: 'text-(--ka-ink-secondary) hover:text-(--ka-ink)'
							}`}
						>
							{getShortGameLabel(game.title)}
						</button>
					{/each}
				</div>
			</div>

			<!-- Spotlight Middle Row -->
			<div class="relative z-10 my-5 grid grid-cols-1 items-center gap-5 md:grid-cols-12">
				<div class="space-y-3 md:col-span-7">
					<h2 class="text-2xl font-bold tracking-tight text-(--ka-ink) sm:text-3xl">
						{activeSpotlight.title}
					</h2>
					<p class="max-w-lg text-sm leading-relaxed text-(--ka-ink-secondary)">
						{activeSpotlight.tagline}
					</p>

					<div class="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[11px]">
						<span
							class="rounded-md border border-(--ka-border) bg-(--ka-subtle) px-2.5 py-1 text-(--ka-ink-secondary)"
						>
							Best
							<strong class="ml-1 font-semibold text-(--ka-ink) tabular-nums">
								{spotMetrics?.bestScore ?? '—'}
							</strong>
						</span>
						<span
							class="rounded-md border border-(--ka-border) bg-(--ka-subtle) px-2.5 py-1 text-(--ka-ink-secondary)"
						>
							Played
							<strong class="ml-1 font-semibold text-(--ka-ink) tabular-nums">
								{formatRunCount(spotMetrics?.plays ?? 0)}
							</strong>
						</span>
						{#if spotMetrics && spotMetrics.stars > 0}
							<span
								class="rounded-md border border-(--ka-medal-gold-border) bg-(--ka-medal-gold-bg) px-2.5 py-1 font-semibold text-(--ka-medal-gold-ink) tabular-nums"
							>
								{spotMetrics.stars}
								{spotMetrics.stars === 1 ? 'Star' : 'Stars'}
							</span>
						{/if}
					</div>
				</div>

				<div class="md:col-span-5">
					<a
						href={resolve('/games/[slug]', { slug: activeSpotlight.slug })}
						onclick={(e) => onLaunchGame(activeSpotlight, e)}
						class="group block overflow-hidden rounded-lg border border-(--ka-border) bg-(--ka-subtle) transition-[border-color,transform] duration-200 hover:border-(--ka-border-strong) motion-safe:hover:-translate-y-0.5"
						aria-label={`Launch ${activeSpotlight.title}`}
					>
						<div class="transition-transform duration-300 motion-safe:group-hover:scale-[1.03]">
							<GameThumbnail game={activeSpotlight} />
						</div>
					</a>
				</div>
			</div>

			<!-- Spotlight Action Bar -->
			<div class="relative z-10 flex flex-wrap items-center gap-2.5">
				<a
					href={resolve('/games/[slug]', { slug: activeSpotlight.slug })}
					onclick={(e) => onLaunchGame(activeSpotlight, e)}
					class="inline-flex h-10 items-center gap-2 rounded-lg bg-(--spot-accent) px-5 text-xs font-semibold text-white transition-colors hover:bg-(--spot-accent-hover) focus-visible:ring-2 focus-visible:ring-(--spot-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ka-surface) focus-visible:outline-none"
				>
					<svg viewBox="0 0 16 16" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
						<path d="M4 2.5 13 8l-9 5.5v-11Z" />
					</svg>
					<span>Play {activeSpotlight.title}</span>
				</a>

				<button
					type="button"
					onclick={onScrollToLeaderboards}
					class="inline-flex h-10 cursor-pointer items-center rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
				>
					View Rankings
				</button>

				<button
					type="button"
					onclick={onSurpriseMe}
					class="ml-auto inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-subtle) hover:text-(--ka-ink)"
				>
					<svg viewBox="0 0 16 16" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
						<path
							d="M2.5 4.5h2l2.3 3.5-2.3 3.5h-2M13.5 4.5h-2L9.2 8l2.3 3.5h2M11.8 3l1.7 1.5L11.8 6M11.8 10l1.7 1.5-1.7 1.5"
							stroke="currentColor"
							stroke-width="1.3"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
					<span>Surprise Me</span>
				</button>
			</div>
		</div>

		<!-- Right Column: Daily Side Quest + Player Pulse -->
		<div class="flex flex-col gap-4 lg:col-span-4">
			{#if dailyQuest}
				{@const questAccentText =
					themeState.mode === 'night'
						? dailyQuest.game.theme.accentTextNight
						: dailyQuest.game.theme.accentTextDay}
				<div
					id="daily-quest"
					style={`--quest-accent: ${dailyQuest.game.theme.accent}; --quest-accent-hover: ${dailyQuest.game.theme.accentHover}; --quest-accent-text: ${questAccentText};`}
					class="flex flex-1 flex-col justify-between rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5"
				>
					<div>
						<div class="flex items-center justify-between gap-2">
							<span
								class="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase"
								style="color: var(--quest-accent-text);"
							>
								<span
									class="h-1.5 w-1.5 rounded-full"
									style="background-color: var(--quest-accent);"
									aria-hidden="true"
								></span>
								Daily Side Quest
							</span>
							<span
								class="font-mono text-[11px] text-(--ka-ink-muted) tabular-nums"
								title="Resets at 00:00 UTC"
							>
								{questCountdown}
							</span>
						</div>

						<h3 class="mt-2.5 text-lg font-bold tracking-tight text-(--ka-ink)">
							{dailyQuest.game.title}
						</h3>
						<p class="mt-1 text-xs leading-relaxed text-(--ka-ink-secondary)">
							{dailyQuest.description}
						</p>
					</div>

					<div class="mt-4 space-y-2.5 border-t border-(--ka-border) pt-3">
						<div class="flex items-center justify-between font-mono text-[11px]">
							<span class="text-(--ka-ink-muted)">Your best</span>
							<span class="font-semibold text-(--ka-ink) tabular-nums">
								{questMetrics?.bestScore ?? 'Unset'}
							</span>
						</div>
						<a
							href={resolve('/games/[slug]', { slug: dailyQuest.game.slug })}
							onclick={(e) => onLaunchGame(dailyQuest.game, e)}
							class="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-(--quest-accent) px-3.5 text-xs font-semibold text-white transition-colors hover:bg-(--quest-accent-hover)"
						>
							<span>Play Today&apos;s Quest</span>
							<span aria-hidden="true">&rarr;</span>
						</a>
					</div>
				</div>
			{/if}

			<!-- Player Pulse / Guest Zero-Friction State -->
			<div class="rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4">
				<div class="mb-2.5 flex items-center justify-between">
					<span
						class="font-mono text-[10px] font-semibold tracking-[0.12em] text-(--ka-ink-muted) uppercase"
					>
						{hasAnyProgress ? 'Your Progress' : 'Guest Play'}
					</span>
					{#if signedIn && globalPoints > 0}
						<span class="font-mono text-[11px] font-semibold text-(--ka-ink) tabular-nums">
							{globalPoints.toLocaleString()} pts
						</span>
					{/if}
				</div>

				{#if hasAnyProgress}
					<div class="grid grid-cols-3 gap-2 text-center">
						<div class="rounded-lg bg-(--ka-subtle) px-2 py-2">
							<p class="font-mono text-sm font-bold text-(--ka-ink) tabular-nums">
								{playerStats.totalStars}
							</p>
							<p class="text-[10px] text-(--ka-ink-muted)">Stars</p>
						</div>
						<div class="rounded-lg bg-(--ka-subtle) px-2 py-2">
							<p class="font-mono text-sm font-bold text-(--ka-ink) tabular-nums">
								{playerStats.gamesPlayed}/{playerStats.totalGames}
							</p>
							<p class="text-[10px] text-(--ka-ink-muted)">Played</p>
						</div>
						<div class="rounded-lg bg-(--ka-subtle) px-2 py-2">
							<p class="font-mono text-sm font-bold text-(--ka-ink) tabular-nums">
								{playerStats.totalRuns}
							</p>
							<p class="text-[10px] text-(--ka-ink-muted)">Runs</p>
						</div>
					</div>

					{#if playerStats.mostRecentGame}
						{@const resumeGame = playerStats.mostRecentGame}
						<a
							href={resolve('/games/[slug]', { slug: resumeGame.slug })}
							onclick={(e) => onLaunchGame(resumeGame, e)}
							class="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-(--ka-border) px-3 py-2 text-xs transition-colors hover:border-(--ka-border-strong) hover:bg-(--ka-subtle)"
						>
							<span class="truncate font-semibold text-(--ka-ink)">
								Resume {resumeGame.title}
							</span>
							<span class="shrink-0 font-mono text-[11px] text-(--ka-ink-secondary) tabular-nums">
								{playerStats.mostRecentMetrics?.bestScore ?? 'Play'} &rarr;
							</span>
						</a>
					{/if}
				{:else}
					<p class="text-xs leading-relaxed text-(--ka-ink-secondary)">
						Launch any game immediately. Runs save locally for this session or sync across devices
						when you sign in.
					</p>
					<button
						type="button"
						onclick={onOpenSignIn}
						class="mt-3 inline-flex h-8 w-full cursor-pointer items-center justify-center rounded-lg border border-(--ka-border) bg-(--ka-subtle) text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
					>
						Sign In to Sync
					</button>
				{/if}
			</div>
		</div>
	</section>
{/if}
