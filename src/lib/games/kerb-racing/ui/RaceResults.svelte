<script lang="ts">
	import {
		formatLapTime,
		type SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type { MedalTier } from '#lib/games/kerb-racing/progression/types.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';
	import NextGameActions from '#lib/platform/ui/NextGameActions.svelte';

	interface Props {
		track: TrackDefinition;
		summary: SessionResultSummary;
		medalEarned: MedalTier;
		isNewBest: boolean;
		unlockedTrackName: string | null;
		hasNextTrack: boolean;
		onRetry: () => void;
		onNextLevel: () => void;
		onBackToMenu: () => void;
	}

	let {
		track,
		summary,
		medalEarned,
		isNewBest,
		unlockedTrackName,
		hasNextTrack,
		onRetry,
		onNextLevel,
		onBackToMenu
	}: Props = $props();
</script>

<div
	use:trapFocus={{}}
	tabindex="-1"
	role="dialog"
	aria-modal="true"
	aria-labelledby="results-title"
	data-testid="race-results"
	class="absolute inset-0 z-20 flex items-center justify-center bg-[var(--ka-hud-scrim)] p-4 backdrop-blur-md"
>
	<div
		class="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] p-6 text-[var(--ka-hud-ink)] shadow-2xl"
	>
		<div class="flex items-center justify-between gap-2">
			<span
				class="text-xs font-semibold tracking-[0.18em] uppercase"
				style="color: var(--ka-warn-ink);"
			>
				Level {track.levelNumber} Complete
			</span>
			<div class="flex items-center gap-1.5">
				{#if summary.mode === 'race'}
					<span
						data-testid="results-position"
						class="rounded bg-[#b92b27] px-2 py-0.5 font-mono text-xs font-bold text-white uppercase"
					>
						P{summary.playerPosition} / {summary.gridCount}
					</span>
				{/if}
				<span
					class="rounded border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] px-2 py-0.5 text-xs font-semibold text-[var(--ka-hud-ink)] uppercase"
				>
					{medalEarned === 'none' ? 'Finished' : `${medalEarned} Medal`}
				</span>
			</div>
		</div>

		<h2 id="results-title" class="mt-1 text-2xl font-bold text-[var(--ka-hud-ink)] uppercase">
			{track.name}
		</h2>

		{#if isNewBest}
			<div
				class="mt-3 rounded-lg border border-[var(--ka-sage-border)] bg-[var(--ka-sage-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--ka-sage-ink)]"
			>
				NEW PERSONAL BEST LAP
			</div>
		{/if}

		{#if unlockedTrackName}
			<div
				class="mt-2 rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--ka-hud-ink)]"
			>
				UNLOCKED NEXT CIRCUIT: {unlockedTrackName.toUpperCase()}
			</div>
		{/if}

		<div
			class="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] p-3.5"
		>
			<div>
				<div class="text-[11px] text-[var(--ka-hud-secondary)] uppercase">Best Lap</div>
				<div class="mt-0.5 font-mono text-lg font-bold text-[var(--ka-hud-ink)] tabular-nums">
					{formatLapTime(summary.bestLapSeconds)}
				</div>
			</div>
			<div>
				<div class="text-[11px] text-[var(--ka-hud-secondary)] uppercase">Total Time</div>
				<div class="mt-0.5 font-mono text-lg font-bold text-[var(--ka-hud-secondary)] tabular-nums">
					{formatLapTime(summary.totalTimeSeconds)}
				</div>
			</div>
		</div>

		{#if summary.mode === 'race' && summary.standings.length > 1}
			<div class="mt-3">
				<div
					class="mb-1.5 text-[11px] font-semibold tracking-wider text-[var(--ka-hud-secondary)] uppercase"
				>
					Grid Classification
				</div>
				<ul
					class="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] p-2 text-xs"
				>
					{#each summary.standings as row (row.id)}
						<li
							class={`flex items-center justify-between rounded px-2 py-1 font-mono tabular-nums ${
								row.isPlayer
									? 'bg-[#b92b27]/12 font-bold text-[var(--ka-hud-ink)]'
									: 'text-[var(--ka-hud-secondary)]'
							}`}
						>
							<span class="flex items-center gap-2 font-sans">
								<span class="w-5 font-mono text-[var(--ka-hud-ink)]">P{row.position}</span>
								<span
									class="inline-block h-2.5 w-2.5 rounded-full border border-[var(--ka-hud-border)]"
									style={`background-color: ${row.liveryHex}`}
								></span>
								<span>{row.name}</span>
							</span>
							<span>
								{row.position === 1
									? row.finished && row.finishTime !== null
										? formatLapTime(row.finishTime)
										: 'LEADER'
									: `+${row.gapToLeaderSeconds.toFixed(1)}s`}
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{:else if summary.lapTimes.length > 0}
			<ul
				class="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] p-2.5 text-xs"
			>
				{#each summary.lapTimes as lapTime, idx (idx)}
					<li class="flex justify-between font-mono text-[var(--ka-hud-ink)] tabular-nums">
						<span>Lap {idx + 1}</span>
						<span>{formatLapTime(lapTime)}</span>
					</li>
				{/each}
			</ul>
		{/if}

		<div class="mt-5 flex flex-col gap-2.5">
			{#if hasNextTrack}
				<button
					type="button"
					data-testid="next-level-btn"
					onclick={onNextLevel}
					class="w-full rounded-lg bg-[var(--ka-cta-bg)] px-4 py-2.5 text-sm font-bold text-[var(--ka-cta-ink)] transition-colors hover:bg-[var(--ka-cta-hover)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Next Circuit
				</button>
			{/if}

			<button
				type="button"
				data-testid="retry-btn"
				onclick={onRetry}
				class="w-full rounded-lg bg-[#b92b27] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Retry Circuit
			</button>

			<button
				type="button"
				data-testid="results-menu-btn"
				onclick={onBackToMenu}
				class="w-full rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] px-4 py-2 text-sm font-semibold text-[var(--ka-hud-ink)] transition-colors hover:bg-[var(--ka-hud-elevated)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Back to Menu
			</button>

			<NextGameActions currentSlug="kerb-racing" />
		</div>
	</div>
</div>
