<script lang="ts">
	import {
		authState,
		fetchGlobalRankings,
		fetchUnifiedGameLeaderboard
	} from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameLeaderboardSpec, GameManifest } from '#lib/platform/game-catalog.js';
	import type {
		GameScoreRow,
		GlobalPlayerRankSummary,
		GlobalRankingRow,
		LeaderboardPeriod,
		PlayerRankSummary
	} from '#lib/platform/leaderboard/types.js';

	interface Props {
		leaderboardGames: readonly GameManifest[];
		tab: string;
		refreshNonce?: number;
	}

	let { leaderboardGames, tab, refreshNonce = 0 }: Props = $props();

	const PERIOD_OPTIONS: readonly { readonly id: LeaderboardPeriod; readonly label: string }[] = [
		{ id: 'all-time', label: 'All-Time' },
		{ id: 'weekly', label: 'Weekly' },
		{ id: 'daily', label: 'Daily' }
	];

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

	let period = $state<LeaderboardPeriod>('all-time');
	let filterBySlug = $state<Record<string, { primary: string; secondary: string }>>({});
	let dbOnline = $state(false);
	let loading = $state(false);
	let hasFetched = $state(false);
	let globalRows = $state<GlobalRankingRow[]>([]);
	let gameRows = $state<GameScoreRow[]>([]);
	let globalPlayerRank = $state<GlobalPlayerRankSummary | null>(null);
	let gamePlayerRank = $state<PlayerRankSummary | null>(null);

	$effect.pre(() => {
		if (Object.keys(filterBySlug).length === 0 && leaderboardGames.length > 0) {
			filterBySlug = buildInitialSelection(leaderboardGames);
		}
	});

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

	const showGlobalPodium = $derived(tab === 'global' && globalRows.length >= 3);
	const showGamePodium = $derived(tab !== 'global' && gameRows.length >= 3);
	const visibleGlobalRows = $derived(showGlobalPodium ? globalRows.slice(3) : globalRows);
	const visibleGameRows = $derived(showGamePodium ? gameRows.slice(3) : gameRows);
	const userInVisibleGlobal = $derived(
		Boolean(authState.user && globalRows.some((r) => r.userId === authState.user?.id))
	);
	const userInVisibleGame = $derived(
		Boolean(authState.user && gameRows.some((r) => r.userId === authState.user?.id))
	);

	function setFilter(slug: string, key: 'primary' | 'secondary', optionId: string): void {
		const current = filterBySlug[slug] ?? { primary: 'default', secondary: '' };
		filterBySlug = { ...filterBySlug, [slug]: { ...current, [key]: optionId } };
	}

	async function loadBoards(
		currentTab: string,
		boardSlug: string | null,
		boardKey: string | null,
		currentPeriod: LeaderboardPeriod,
		includeMe: boolean,
		signal: AbortSignal
	): Promise<void> {
		loading = true;
		if (currentTab === 'global' || !boardSlug || !boardKey) {
			const res = await fetchGlobalRankings(signal, { includeMe });
			if (signal.aborted) return;
			dbOnline = res.online;
			globalRows = res.entries;
			globalPlayerRank = res.playerRank;
			hasFetched = true;
			loading = false;
			return;
		}
		const res = await fetchUnifiedGameLeaderboard(boardSlug, boardKey, signal, {
			period: currentPeriod,
			includeMe
		});
		if (signal.aborted) return;
		dbOnline = res.online;
		gameRows = res.entries;
		gamePlayerRank = res.playerRank;
		hasFetched = true;
		loading = false;
	}

	function medalClasses(rank: number): string {
		if (rank === 1) {
			return 'border-(--ka-medal-gold-border) bg-(--ka-medal-gold-bg) text-(--ka-medal-gold-ink)';
		}
		if (rank === 2) {
			return 'border-(--ka-medal-silver-border) bg-(--ka-medal-silver-bg) text-(--ka-medal-silver-ink)';
		}
		return 'border-(--ka-medal-bronze-border) bg-(--ka-medal-bronze-bg) text-(--ka-medal-bronze-ink)';
	}

	$effect(() => {
		void refreshNonce;
		const currentTab = tab;
		const boardSlug = activeGame?.slug ?? null;
		const boardKey = activeBoardKey;
		const currentPeriod = period;
		const includeMe = authState.user !== null;
		const request = new AbortController();
		void loadBoards(currentTab, boardSlug, boardKey, currentPeriod, includeMe, request.signal);
		return () => request.abort();
	});
</script>

{#snippet podiumGrid(
	items: readonly {
		readonly userId: string;
		readonly rank: number;
		readonly handle: string;
		readonly primary: string;
		readonly secondary: string;
	}[]
)}
	<div class="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3 md:items-end">
		{#each items as entry (entry.userId)}
			<div
				class={`rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4 text-center ${
					entry.rank === 1 ? 'md:-translate-y-1.5 md:py-5' : ''
				}`}
			>
				<span
					class={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${medalClasses(entry.rank)}`}
				>
					#{entry.rank}
					{entry.rank === 1 ? 'Champion' : entry.rank === 2 ? 'Silver' : 'Bronze'}
				</span>
				<p class="mt-2.5 truncate text-base font-bold text-(--ka-ink)">{entry.handle}</p>
				<p class="mt-1 font-mono text-lg font-bold text-(--ka-ink) tabular-nums">
					{entry.primary}
				</p>
				<p class="mt-1 font-mono text-[10px] text-(--ka-ink-muted) uppercase">{entry.secondary}</p>
			</div>
		{/each}
	</div>
{/snippet}

{#snippet pinnedRankRow(rank: number, handle: string, value: string)}
	<div
		class="mt-3 flex items-center justify-between border-t border-(--ka-border-strong) bg-(--ka-subtle) px-4 py-2.5 text-xs"
	>
		<span class="font-semibold text-(--ka-ink)">
			<span class="mr-2 font-mono tabular-nums">#{rank}</span>
			{handle} (You)
		</span>
		<span class="font-mono font-bold text-(--ka-ink) tabular-nums">{value}</span>
	</div>
{/snippet}

{#if activeGame && activeSpec}
	{@const selection = filterBySlug[activeGame.slug]}
	<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
		<div class="flex flex-wrap gap-1.5">
			{#each activeSpec.primaryOptions as opt (opt.id)}
				{@const isSelected = selection?.primary === opt.id}
				<button
					type="button"
					aria-pressed={isSelected}
					onclick={() => setFilter(activeGame.slug, 'primary', opt.id)}
					style={isSelected ? `background-color: ${activeGame.theme.accent}; color: #ffffff;` : ''}
					class={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
						isSelected
							? ''
							: 'text-(--ka-ink-secondary) hover:bg-(--ka-subtle) hover:text-(--ka-ink)'
					}`}
				>
					{opt.label}
				</button>
			{/each}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			{#if activeSpec.secondaryOptions && activeSpec.secondaryOptions.length > 0}
				<div class="flex gap-1 border-r border-(--ka-border) pr-2">
					{#each activeSpec.secondaryOptions as opt (opt.id)}
						{@const isSelected = selection?.secondary === opt.id}
						<button
							type="button"
							aria-pressed={isSelected}
							onclick={() => setFilter(activeGame.slug, 'secondary', opt.id)}
							class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold ${
								isSelected
									? 'bg-(--ka-subtle) text-(--ka-ink)'
									: 'text-(--ka-ink-secondary) hover:text-(--ka-ink)'
							}`}
						>
							{opt.label}
						</button>
					{/each}
				</div>
			{/if}

			<div
				class="flex items-center gap-0.5 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-0.5"
				role="group"
				aria-label="Leaderboard timeframe"
			>
				{#each PERIOD_OPTIONS as opt (opt.id)}
					<button
						type="button"
						aria-pressed={period === opt.id}
						onclick={() => (period = opt.id)}
						class={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
							period === opt.id
								? 'bg-(--ka-surface) text-(--ka-ink)'
								: 'text-(--ka-ink-secondary) hover:text-(--ka-ink)'
						}`}
					>
						{opt.label}
					</button>
				{/each}
			</div>
		</div>
	</div>
{/if}

{#if loading || !hasFetched}
	<div class="px-5 py-10 text-center text-xs text-(--ka-ink-muted)" role="status">
		Loading leaderboard...
	</div>
{:else if !dbOnline}
	<div class="px-5 py-10 text-center">
		<p class="text-sm font-semibold text-(--ka-ink)">Offline Guest Mode Active</p>
		<p class="mx-auto mt-1 max-w-md text-xs text-(--ka-ink-secondary)">
			Guest session progress clears when your browser closes. Sign in when MongoDB is online to post
			and view global rankings.
		</p>
	</div>
{:else if tab === 'global'}
	{#if globalRows.length === 0}
		<div class="px-5 py-10 text-center text-xs text-(--ka-ink-muted)">
			No global scores posted yet. Sign in and set a ranked record to claim #1.
		</div>
	{:else}
		{#if showGlobalPodium}
			{@render podiumGrid(
				[globalRows[1], globalRows[0], globalRows[2]].map((r) => ({
					userId: r.userId,
					rank: r.rank,
					handle: r.handle,
					primary: `${r.arcadePoints.toLocaleString()} pts`,
					secondary: `${r.goldMedals}G · ${r.silverMedals}S · ${r.bronzeMedals}B`
				}))
			)}
		{/if}

		{#if visibleGlobalRows.length > 0}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs">
					<thead class="border-b border-(--ka-border) text-[11px] text-(--ka-ink-muted) uppercase">
						<tr>
							<th class="px-4 py-2.5">Rank</th>
							<th class="px-4 py-2.5">Player</th>
							<th class="px-4 py-2.5 text-right">Points</th>
							<th class="px-4 py-2.5 text-right">Medals (G/S/B)</th>
							<th class="px-4 py-2.5 text-right">Race Wins</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-(--ka-border)">
						{#each visibleGlobalRows as row (row.userId)}
							<tr
								class={authState.user?.id === row.userId
									? 'bg-(--ka-subtle)'
									: 'hover:bg-(--ka-subtle)/70'}
							>
								<td class="px-4 py-2.5 font-mono font-bold text-(--ka-ink) tabular-nums">
									#{row.rank}
								</td>
								<td class="px-4 py-2.5 font-semibold text-(--ka-ink)">{row.handle}</td>
								<td class="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
									{row.arcadePoints}
								</td>
								<td class="px-4 py-2.5 text-right font-mono text-(--ka-ink-secondary) tabular-nums">
									{row.goldMedals} / {row.silverMedals} / {row.bronzeMedals}
								</td>
								<td class="px-4 py-2.5 text-right font-mono text-(--ka-ink-secondary) tabular-nums">
									{row.raceWins}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		{#if globalPlayerRank && authState.user && !userInVisibleGlobal}
			{@render pinnedRankRow(
				globalPlayerRank.rank,
				authState.user.handle,
				`${globalPlayerRank.arcadePoints.toLocaleString()} pts`
			)}
		{/if}
	{/if}
{:else if activeSpec && gameRows.length === 0}
	<div class="px-5 py-10 text-center text-xs text-(--ka-ink-muted)" role="status">
		{activeSpec.emptyText}
	</div>
{:else if activeSpec}
	{#if showGamePodium}
		{@render podiumGrid(
			[gameRows[1], gameRows[0], gameRows[2]].map((r) => ({
				userId: r.userId,
				rank: r.rank,
				handle: r.handle,
				primary: r.formattedValue,
				secondary: r.meta?.verifiedVersion === 1 ? 'Replay verified' : 'Summary record'
			}))
		)}
	{/if}

	{#if visibleGameRows.length > 0}
		<div class="overflow-x-auto">
			<table class="w-full text-left text-xs" aria-label={activeSpec.tableLabel}>
				<thead class="border-b border-(--ka-border) text-[11px] text-(--ka-ink-muted) uppercase">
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
				<tbody class="divide-y divide-(--ka-border)">
					{#each visibleGameRows as row (row.userId)}
						{@const swatchHex =
							activeSpec.swatchMetaKey && typeof row.meta[activeSpec.swatchMetaKey] === 'string'
								? String(row.meta[activeSpec.swatchMetaKey])
								: null}
						<tr
							class={authState.user?.id === row.userId
								? 'bg-(--ka-subtle)'
								: 'hover:bg-(--ka-subtle)/70'}
						>
							<td class="px-4 py-2.5 font-mono font-bold text-(--ka-ink) tabular-nums">
								#{row.rank}
							</td>
							<td class="px-4 py-2.5">
								<span class="inline-flex items-center gap-2 font-semibold text-(--ka-ink)">
									{#if activeSpec.swatchMetaKey}
										<span
											class="inline-block h-2.5 w-2.5 rounded-full border border-(--ka-border)"
											style={`background-color: ${swatchHex ?? activeSpec.swatchFallback ?? '#b92b27'}`}
										></span>
									{/if}
									{row.handle}
									<small class="font-normal text-(--ka-ink-secondary)">
										{row.meta?.verifiedVersion === 1 ? 'Replay verified' : 'Summary only'}
									</small>
								</span>
							</td>
							{#if activeSpec.metaColumns}
								{#each activeSpec.metaColumns as col (col.key)}
									{@const rawMeta = row.meta[col.key]}
									<td class="px-4 py-2.5 text-(--ka-ink-secondary) uppercase">
										{typeof rawMeta === 'string' || typeof rawMeta === 'number'
											? rawMeta
											: col.fallback}
									</td>
								{/each}
							{/if}
							<td class="px-4 py-2.5 text-right font-mono font-bold text-(--ka-ink) tabular-nums">
								{row.formattedValue}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	{#if gamePlayerRank && authState.user && !userInVisibleGame}
		{@render pinnedRankRow(
			gamePlayerRank.rank,
			authState.user.handle,
			gamePlayerRank.formattedValue
		)}
	{/if}
{/if}
