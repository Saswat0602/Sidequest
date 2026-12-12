<script lang="ts">
	import { onMount } from 'svelte';
	import {
		fetchGlobalRankings,
		fetchUnifiedGameLeaderboard
	} from '#lib/platform/auth/client-auth.svelte.js';
	import {
		getLeaderboardGames,
		type GameLeaderboardSpec,
		type GameManifest
	} from '#lib/platform/game-catalog.js';
	import type { GameScoreRow, GlobalRankingRow } from '#lib/platform/leaderboard/types.js';

	interface Props {
		refreshNonce?: number;
	}

	let { refreshNonce = 0 }: Props = $props();

	const leaderboardGames = getLeaderboardGames();

	function buildInitialSelection(
		games: readonly GameManifest[]
	): Record<string, { primary: string; secondary: string }> {
		const initial: Record<string, { primary: string; secondary: string }> = {};
		for (const game of games) {
			const spec = game.leaderboard;
			if (!spec) continue;
			initial[game.slug] = {
				primary: spec.primaryOptions[0]?.id ?? 'default',
				secondary: spec.secondaryOptions?.[0]?.id ?? ''
			};
		}
		return initial;
	}

	let sectionEl = $state<HTMLElement | null>(null);
	let activated = $state(false);
	let tab = $state<string>('global');
	let filterBySlug = $state<Record<string, { primary: string; secondary: string }>>(
		buildInitialSelection(leaderboardGames)
	);
	let dbOnline = $state(false);
	let loading = $state(false);
	let hasFetched = $state(false);
	let globalRows = $state<GlobalRankingRow[]>([]);
	let gameRows = $state<GameScoreRow[]>([]);
	let requestCounter = 0;

	const activeGame = $derived(
		tab === 'global' ? null : (leaderboardGames.find((g) => g.slug === tab) ?? null)
	);

	const activeSpec = $derived<GameLeaderboardSpec | null>(activeGame?.leaderboard ?? null);

	const activeBoardKey = $derived.by(() => {
		if (!activeGame || !activeSpec) return null;
		const selection = filterBySlug[activeGame.slug];
		const primary = selection?.primary ?? activeSpec.primaryOptions[0]?.id ?? 'default';
		const secondary = selection?.secondary ?? activeSpec.secondaryOptions?.[0]?.id ?? '';
		return secondary ? `${primary}:${secondary}` : primary;
	});

	function selectTab(nextTab: string): void {
		tab = nextTab;
		activated = true;
	}

	function setPrimaryFilter(slug: string, optionId: string): void {
		const current = filterBySlug[slug] ?? { primary: optionId, secondary: '' };
		filterBySlug = {
			...filterBySlug,
			[slug]: { ...current, primary: optionId }
		};
		activated = true;
	}

	function setSecondaryFilter(slug: string, optionId: string): void {
		const current = filterBySlug[slug] ?? { primary: 'default', secondary: optionId };
		filterBySlug = {
			...filterBySlug,
			[slug]: { ...current, secondary: optionId }
		};
		activated = true;
	}

	async function loadBoards(
		currentTab: string,
		boardSlug: string | null,
		boardKey: string | null
	): Promise<void> {
		const seq = ++requestCounter;
		loading = true;

		if (currentTab === 'global' || !boardSlug || !boardKey) {
			const globalRes = await fetchGlobalRankings();
			if (seq !== requestCounter) return;
			dbOnline = globalRes.online;
			globalRows = globalRes.entries;
			hasFetched = true;
			loading = false;
			return;
		}

		const res = await fetchUnifiedGameLeaderboard(boardSlug, boardKey);
		if (seq !== requestCounter) return;
		dbOnline = res.online;
		gameRows = res.entries;
		hasFetched = true;
		loading = false;
	}

	onMount(() => {
		if (typeof IntersectionObserver === 'undefined' || !sectionEl) {
			activated = true;
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					activated = true;
					observer.disconnect();
				}
			},
			{ rootMargin: '0px' }
		);
		observer.observe(sectionEl);
		return () => observer.disconnect();
	});

	$effect(() => {
		void refreshNonce;
		const currentTab = tab;
		const boardSlug = activeGame?.slug ?? null;
		const boardKey = activeBoardKey;
		if (!activated) return;
		void loadBoards(currentTab, boardSlug, boardKey);
	});
</script>

<section
	bind:this={sectionEl}
	id="leaderboards"
	data-testid="leaderboard-section"
	class="border-t border-[var(--ka-border)] py-8 sm:py-10"
	aria-label="Global and Game Leaderboards"
>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-xl font-bold tracking-tight text-[var(--ka-ink)]">Leaderboards</h2>

		<div
			class="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] p-1"
		>
			<button
				type="button"
				data-testid="board-tab-global"
				onclick={() => selectTab('global')}
				class={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
					tab === 'global'
						? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
						: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
				}`}
			>
				Global Arcade
			</button>
			{#each leaderboardGames as game (game.slug)}
				{@const spec = game.leaderboard}
				<button
					type="button"
					data-testid={spec?.tabTestId ?? `board-tab-${game.slug}`}
					onclick={() => selectTab(game.slug)}
					class={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
						tab === game.slug
							? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
							: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
					}`}
				>
					{spec?.tabLabel ?? game.title}
				</button>
			{/each}
		</div>
	</div>

	<div
		class="mt-5 min-h-[160px] overflow-hidden rounded-xl border border-[var(--ka-border)] bg-[var(--ka-surface)]"
	>
		{#if activeGame && activeSpec}
			{@const selection = filterBySlug[activeGame.slug]}
			<div
				class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ka-border)] bg-[var(--ka-subtle)] px-4 py-2.5"
			>
				<div class="flex flex-wrap gap-1.5">
					{#each activeSpec.primaryOptions as opt (opt.id)}
						{@const isSelected = selection?.primary === opt.id}
						<button
							type="button"
							aria-pressed={isSelected}
							onclick={() => setPrimaryFilter(activeGame.slug, opt.id)}
							style={isSelected
								? `border-color: ${activeGame.theme.accent}; background-color: ${activeGame.theme.accent}; color: #ffffff;`
								: ''}
							class={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
								isSelected
									? ''
									: 'border-[var(--ka-border)] bg-[var(--ka-surface)] text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
							}`}
						>
							{opt.label}
						</button>
					{/each}
				</div>
				{#if activeSpec.secondaryOptions && activeSpec.secondaryOptions.length > 0}
					<div class="flex gap-1.5">
						{#each activeSpec.secondaryOptions as opt (opt.id)}
							{@const isSelected = selection?.secondary === opt.id}
							<button
								type="button"
								aria-pressed={isSelected}
								onclick={() => setSecondaryFilter(activeGame.slug, opt.id)}
								class={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
									isSelected
										? 'border-[var(--ka-border-strong)] bg-[var(--ka-surface)] text-[var(--ka-ink)]'
										: 'border-transparent text-[var(--ka-ink-secondary)]'
								}`}
							>
								{opt.label}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}

		{#if !activated || loading || !hasFetched}
			<div class="px-5 py-8 text-center text-xs text-[var(--ka-ink-muted)]" role="status">
				{activated
					? 'Loading leaderboard...'
					: 'Scroll into view or select a board to load rankings.'}
			</div>
		{:else if !dbOnline}
			<div class="px-5 py-8 text-center">
				<p class="text-sm font-semibold text-[var(--ka-ink)]">Offline Guest Mode Active</p>
				<p class="mt-1 text-xs text-[var(--ka-ink-secondary)]">
					Guest session progress clears when your browser closes. Sign in when MongoDB is online to
					post and view global rankings.
				</p>
			</div>
		{:else if tab === 'global'}
			{#if globalRows.length === 0}
				<div class="px-5 py-8 text-center text-xs text-[var(--ka-ink-muted)]">
					No global scores posted yet. Sign in and set a ranked record to claim #1.
				</div>
			{:else}
				<div class="overflow-x-auto">
					<table class="w-full text-left text-xs">
						<thead
							class="border-b border-[var(--ka-border)] bg-[var(--ka-subtle)] text-[11px] text-[var(--ka-ink-muted)] uppercase"
						>
							<tr>
								<th class="px-4 py-2.5">Rank</th>
								<th class="px-4 py-2.5">Player</th>
								<th class="px-4 py-2.5 text-right">Points</th>
								<th class="px-4 py-2.5 text-right">Medals (G/S/B)</th>
								<th class="px-4 py-2.5 text-right">Race Wins</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-[var(--ka-border)]">
							{#each globalRows as row (row.userId)}
								<tr class="hover:bg-[var(--ka-subtle)]">
									<td class="px-4 py-2.5 font-mono font-bold text-[var(--ka-ink)]">#{row.rank}</td>
									<td class="px-4 py-2.5 font-semibold text-[var(--ka-ink)]">{row.handle}</td>
									<td class="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
										{row.arcadePoints}
									</td>
									<td
										class="px-4 py-2.5 text-right font-mono text-[var(--ka-ink-secondary)] tabular-nums"
									>
										{row.goldMedals} / {row.silverMedals} / {row.bronzeMedals}
									</td>
									<td
										class="px-4 py-2.5 text-right font-mono text-[var(--ka-ink-secondary)] tabular-nums"
									>
										{row.raceWins}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		{:else if activeSpec && gameRows.length === 0}
			<div class="px-5 py-8 text-center text-xs text-[var(--ka-ink-muted)]" role="status">
				{activeSpec.emptyText}
			</div>
		{:else if activeSpec}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs" aria-label={activeSpec.tableLabel}>
					<thead
						class="border-b border-[var(--ka-border)] bg-[var(--ka-subtle)] text-[11px] text-[var(--ka-ink-muted)] uppercase"
					>
						<tr>
							<th class="px-4 py-2.5">Rank</th>
							<th class="px-4 py-2.5">{activeSpec.playerColumnLabel}</th>
							{#if activeSpec.metaColumns}
								{#each activeSpec.metaColumns as col (col.key)}
									<th class="px-4 py-2.5">{col.label}</th>
								{/each}
							{/if}
							<th class="px-4 py-2.5 text-right">{activeSpec.scoreColumnLabel}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--ka-border)]">
						{#each gameRows as row (row.userId)}
							{@const swatchHex =
								activeSpec.swatchMetaKey && typeof row.meta[activeSpec.swatchMetaKey] === 'string'
									? String(row.meta[activeSpec.swatchMetaKey])
									: null}
							<tr class="hover:bg-[var(--ka-subtle)]">
								<td class="px-4 py-2.5 font-mono font-bold text-[var(--ka-ink)]">#{row.rank}</td>
								<td class="px-4 py-2.5">
									<span class="inline-flex items-center gap-2 font-semibold text-[var(--ka-ink)]">
										{#if activeSpec.swatchMetaKey}
											<span
												class="inline-block h-2.5 w-2.5 rounded-full border border-[var(--ka-border)]"
												style={`background-color: ${swatchHex ?? activeSpec.swatchFallback ?? '#b92b27'}`}
											></span>
										{/if}
										{row.handle}
									</span>
								</td>
								{#if activeSpec.metaColumns}
									{#each activeSpec.metaColumns as col (col.key)}
										{@const rawMeta = row.meta[col.key]}
										<td class="px-4 py-2.5 text-[var(--ka-ink-secondary)] uppercase">
											{typeof rawMeta === 'string' || typeof rawMeta === 'number'
												? rawMeta
												: col.fallback}
										</td>
									{/each}
								{/if}
								<td
									class="px-4 py-2.5 text-right font-mono font-bold text-[var(--ka-ink)] tabular-nums"
								>
									{row.formattedValue}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</section>
