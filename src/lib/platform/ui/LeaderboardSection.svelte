<script lang="ts">
	import StageLeaderboard from '#lib/games/neon-dash/ui/StageLeaderboard.svelte';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import {
		fetchGlobalRankings,
		fetchUnifiedGameLeaderboard
	} from '#lib/platform/auth/client-auth.svelte.js';
	import type { GameScoreRow, GlobalRankingRow } from '#lib/platform/leaderboard/types.js';

	interface Props {
		refreshNonce?: number;
	}

	let { refreshNonce = 0 }: Props = $props();

	let tab = $state<'global' | 'kerb-racing' | 'neon-dash'>('global');
	let selectedTrackId = $state(TRACK_CATALOG[0]?.id ?? 'club-circuit');
	let selectedMode = $state<'race' | 'time-trial'>('race');
	let dbOnline = $state(false);
	let loading = $state(true);
	let globalRows = $state<GlobalRankingRow[]>([]);
	let trackRows = $state<GameScoreRow[]>([]);
	let requestCounter = 0;

	async function loadBoards(trackId: string, mode: 'race' | 'time-trial'): Promise<void> {
		const seq = ++requestCounter;
		loading = true;
		const [globalRes, kerbRes] = await Promise.all([
			fetchGlobalRankings(),
			fetchUnifiedGameLeaderboard('kerb-racing', `${trackId}:${mode}`)
		]);
		if (seq !== requestCounter) return;
		dbOnline = globalRes.online || kerbRes.online;
		globalRows = globalRes.entries;
		trackRows = kerbRes.entries;
		loading = false;
	}

	$effect(() => {
		void refreshNonce;
		void loadBoards(selectedTrackId, selectedMode);
	});
</script>

<section
	id="leaderboards"
	data-testid="leaderboard-section"
	class="border-t border-[var(--ka-border)] py-12 sm:py-14"
	aria-label="Global and Game Leaderboards"
>
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 class="text-2xl font-bold tracking-tight text-[var(--ka-ink)]">Leaderboards</h2>
			<p class="mt-1 text-sm text-[var(--ka-ink-secondary)]">
				View Global Arcade standings, Kerb Racing lap times, and Neon Dash stage records.
			</p>
		</div>

		<div
			class="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] p-1"
		>
			<button
				type="button"
				data-testid="board-tab-global"
				onclick={() => {
					tab = 'global';
				}}
				class={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
					tab === 'global'
						? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
						: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
				}`}
			>
				Global Arcade
			</button>
			<button
				type="button"
				data-testid="board-tab-kerb"
				onclick={() => {
					tab = 'kerb-racing';
				}}
				class={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
					tab === 'kerb-racing'
						? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
						: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
				}`}
			>
				Kerb Racing
			</button>
			<button
				type="button"
				data-testid="board-tab-neon-dash"
				onclick={() => {
					tab = 'neon-dash';
				}}
				class={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
					tab === 'neon-dash'
						? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
						: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
				}`}
			>
				Neon Dash
			</button>
		</div>
	</div>

	<div
		class="mt-5 overflow-hidden rounded-xl border border-[var(--ka-border)] bg-[var(--ka-surface)]"
	>
		{#if tab === 'kerb-racing'}
			<div
				class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ka-border)] bg-[var(--ka-subtle)] px-4 py-2.5"
			>
				<div class="flex flex-wrap gap-1.5">
					{#each TRACK_CATALOG as t (t.id)}
						<button
							type="button"
							onclick={() => {
								selectedTrackId = t.id;
							}}
							class={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
								selectedTrackId === t.id
									? 'border-[#b92b27] bg-[#b92b27] text-white'
									: 'border-[var(--ka-border)] bg-[var(--ka-surface)] text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
							}`}
						>
							{t.name}
						</button>
					{/each}
				</div>
				<div class="flex gap-1.5">
					<button
						type="button"
						onclick={() => {
							selectedMode = 'race';
						}}
						class={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
							selectedMode === 'race'
								? 'border-[var(--ka-border-strong)] bg-[var(--ka-surface)] text-[var(--ka-ink)]'
								: 'border-transparent text-[var(--ka-ink-secondary)]'
						}`}
					>
						Grand Prix
					</button>
					<button
						type="button"
						onclick={() => {
							selectedMode = 'time-trial';
						}}
						class={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
							selectedMode === 'time-trial'
								? 'border-[var(--ka-border-strong)] bg-[var(--ka-surface)] text-[var(--ka-ink)]'
								: 'border-transparent text-[var(--ka-ink-secondary)]'
						}`}
					>
						Time Trial
					</button>
				</div>
			</div>
		{/if}

		{#if tab === 'neon-dash'}
			<StageLeaderboard {refreshNonce} />
		{:else if loading}
			<div class="px-5 py-8 text-center text-xs text-[var(--ka-ink-muted)]">
				Loading leaderboard...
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
					No global scores posted yet. Sign in and set a lap on Kerb Racing to claim #1.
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
		{:else if trackRows.length === 0}
			<div class="px-5 py-8 text-center text-xs text-[var(--ka-ink-muted)]">
				No records yet for this circuit and mode.
			</div>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs">
					<thead
						class="border-b border-[var(--ka-border)] bg-[var(--ka-subtle)] text-[11px] text-[var(--ka-ink-muted)] uppercase"
					>
						<tr>
							<th class="px-4 py-2.5">Rank</th>
							<th class="px-4 py-2.5">Driver</th>
							<th class="px-4 py-2.5">Car</th>
							<th class="px-4 py-2.5">Medal</th>
							<th class="px-4 py-2.5 text-right">Best Lap</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--ka-border)]">
						{#each trackRows as row (row.userId)}
							{@const liveryHex =
								typeof row.meta.liveryHex === 'string' ? row.meta.liveryHex : '#b92b27'}
							{@const carId = typeof row.meta.carId === 'string' ? row.meta.carId : 'gt3'}
							{@const medal = typeof row.meta.medal === 'string' ? row.meta.medal : 'none'}
							<tr class="hover:bg-[var(--ka-subtle)]">
								<td class="px-4 py-2.5 font-mono font-bold text-[var(--ka-ink)]">#{row.rank}</td>
								<td class="px-4 py-2.5">
									<span class="inline-flex items-center gap-2 font-semibold text-[var(--ka-ink)]">
										<span
											class="inline-block h-2.5 w-2.5 rounded-full border border-[var(--ka-border)]"
											style={`background-color: ${liveryHex}`}
										></span>
										{row.handle}
									</span>
								</td>
								<td class="px-4 py-2.5 text-[var(--ka-ink-secondary)] uppercase">{carId}</td>
								<td class="px-4 py-2.5 text-[var(--ka-ink-secondary)] uppercase">{medal}</td>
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
