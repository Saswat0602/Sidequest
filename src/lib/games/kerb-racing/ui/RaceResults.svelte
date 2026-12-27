<script lang="ts">
	import {
		formatLapTime,
		type SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import { KERB_MAX_DRIVER_LEVEL } from '#lib/games/kerb-racing/progression/economy.js';
	import type { MedalTier } from '#lib/games/kerb-racing/progression/types.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import { getLevelProgress, type RunRewardSummary } from '#lib/platform/progression/economy.js';
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';
	import NextGameActions from '#lib/platform/ui/NextGameActions.svelte';

	interface Props {
		track: TrackDefinition;
		summary: SessionResultSummary;
		medalEarned: MedalTier;
		isNewBest: boolean;
		unlockedTrackName: string | null;
		rewards: RunRewardSummary | null;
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
		rewards,
		hasNextTrack,
		onRetry,
		onNextLevel,
		onBackToMenu
	}: Props = $props();

	const lv = $derived(rewards ? getLevelProgress(rewards.wallet.xp, KERB_MAX_DRIVER_LEVEL) : null);
	const isRaceDnf = $derived(
		Boolean(summary.dnf) ||
			(summary.mode === 'race' &&
				summary.targetLaps !== undefined &&
				summary.lapTimes.length < summary.targetLaps)
	);

	function formatStandingStatus(row: SessionResultSummary['standings'][number]): string {
		if (!row.finished) {
			return isRaceDnf || row.isPlayer ? 'DNF' : 'Running';
		}
		if (row.position === 1) {
			return row.finishTime !== null ? formatLapTime(row.finishTime) : 'LEADER';
		}
		return `+${row.gapToLeaderSeconds.toFixed(1)}s`;
	}
</script>

<div
	use:trapFocus={{}}
	tabindex="-1"
	role="dialog"
	aria-modal="true"
	aria-labelledby="results-title"
	data-testid="race-results"
	class="absolute inset-0 z-20 flex items-center justify-center bg-(--ka-hud-scrim) p-4 backdrop-blur-md"
>
	<div
		class="max-h-full w-full max-w-md overflow-y-auto border border-(--ka-hud-border) bg-(--ka-hud-panel) p-6 text-(--ka-hud-ink)"
	>
		<div class="flex items-center justify-between gap-2">
			<span
				data-testid="results-heading-status"
				class="text-xs font-semibold tracking-[0.18em] uppercase"
				style="color: var(--ka-warn-ink);"
			>
				{isRaceDnf ? 'Race Ended (DNF)' : `Circuit ${track.levelNumber} Complete`}
			</span>
			<div class="flex items-center gap-1.5">
				{#if summary.mode === 'race'}
					<span
						data-testid="results-position"
						class="rounded bg-[#b92b27] px-2 py-0.5 font-mono text-xs font-bold text-white uppercase"
					>
						{isRaceDnf ? 'DNF' : `P${summary.playerPosition} / ${summary.gridCount}`}
					</span>
				{/if}
				<span
					class="border border-(--ka-hud-border) px-2 py-0.5 text-xs font-semibold text-(--ka-hud-ink) uppercase"
				>
					{isRaceDnf ? 'Unfinished' : medalEarned === 'none' ? 'Finished' : `${medalEarned} Medal`}
				</span>
			</div>
		</div>

		<h2 id="results-title" class="mt-1 text-2xl font-bold text-(--ka-hud-ink) uppercase">
			{track.name}
		</h2>

		{#if isNewBest}
			<div
				class="mt-2.5 border-l-2 border-(--ka-sage-border) bg-(--ka-sage-bg) px-3 py-1.5 text-xs font-semibold text-(--ka-sage-ink)"
			>
				New Personal Best Lap
			</div>
		{/if}

		{#if unlockedTrackName}
			<div
				class="mt-2 border-l-2 border-[#b92b27] bg-(--ka-warn-bg) px-3 py-1.5 text-xs font-semibold text-(--ka-warn-ink)"
			>
				Unlocked Next Circuit: {unlockedTrackName}
			</div>
		{/if}

		{#if rewards && lv}
			<div
				data-testid="results-rewards"
				class="mt-3.5 border-y border-(--ka-hud-border) py-3 text-xs"
			>
				<div class="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
					<span class="font-bold text-(--ka-hud-ink)">
						+{rewards.xpEarned} XP ·
						<span class="text-(--ka-warn-ink)">+{rewards.coinsEarned} Cr</span>
					</span>
					<span class="font-semibold text-(--ka-hud-secondary)">
						{rewards.leveledUp ? `LEVEL UP! LV.${rewards.newLevel}` : `Driver Lv.${lv.level}`}
					</span>
				</div>
				<div class="mt-1.5 h-1.5 w-full overflow-hidden bg-(--ka-hud-track)">
					<div class="h-full bg-[#b92b27]" style={`width: ${Math.round(lv.progress * 100)}%`}></div>
				</div>
				{#if rewards.unlockedMilestones.length > 0}
					<div
						class="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold text-(--ka-hud-secondary) uppercase"
					>
						{#each rewards.unlockedMilestones as badge (badge)}
							<span class="border border-(--ka-hud-border) px-1.5 py-0.5">{badge}</span>
						{/each}
					</div>
				{/if}
			</div>
		{/if}

		<div class="mt-3.5 grid grid-cols-3 gap-3 border-b border-(--ka-hud-border) pb-3.5">
			<div>
				<div class="text-[10px] text-(--ka-hud-secondary) uppercase">Best Lap</div>
				<div class="mt-0.5 font-mono text-base font-bold text-(--ka-hud-ink) tabular-nums">
					{formatLapTime(summary.bestLapSeconds)}
				</div>
			</div>
			<div>
				<div class="text-[10px] text-(--ka-hud-secondary) uppercase">Total Time</div>
				<div class="mt-0.5 font-mono text-base font-bold text-(--ka-hud-secondary) tabular-nums">
					{formatLapTime(summary.totalTimeSeconds)}
				</div>
			</div>
			<div>
				<div class="text-[10px] text-(--ka-hud-secondary) uppercase">Wall Hits</div>
				<div class="mt-0.5 font-mono text-base font-bold text-(--ka-hud-ink) tabular-nums">
					{summary.wallHits ?? 0}
				</div>
			</div>
		</div>

		{#if summary.mode === 'race' && summary.standings.length > 1}
			<ul class="mt-3 max-h-32 divide-y divide-(--ka-hud-border) overflow-y-auto text-xs">
				{#each summary.standings as row (row.id)}
					<li
						class={`flex items-center justify-between py-1.5 font-mono tabular-nums ${
							row.isPlayer ? 'font-bold text-(--ka-hud-ink)' : 'text-(--ka-hud-secondary)'
						}`}
					>
						<span class="flex items-center gap-2">
							<span class="w-5 font-mono text-(--ka-hud-ink)">P{row.position}</span>
							<span
								class="inline-block h-2 w-2 rounded-full border border-(--ka-hud-border)"
								style={`background-color: ${row.liveryHex}`}
							></span>
							<span>{row.name}</span>
						</span>
						<span>{formatStandingStatus(row)}</span>
					</li>
				{/each}
			</ul>
		{:else if summary.lapTimes.length > 0}
			<ul class="mt-3 max-h-32 divide-y divide-(--ka-hud-border) overflow-y-auto text-xs">
				{#each summary.lapTimes as lapTime, idx (idx)}
					<li class="flex justify-between py-1 font-mono text-(--ka-hud-ink) tabular-nums">
						<span>Lap {idx + 1}</span>
						<span>{formatLapTime(lapTime)}</span>
					</li>
				{/each}
			</ul>
		{/if}

		<div class="mt-4 flex flex-col gap-2">
			{#if hasNextTrack}
				<button
					type="button"
					data-testid="next-level-btn"
					onclick={onNextLevel}
					class="w-full rounded bg-(--ka-cta-bg) px-4 py-2.5 text-sm font-bold text-(--ka-cta-ink) transition-colors hover:bg-(--ka-cta-hover) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Next Circuit
				</button>
			{/if}

			<button
				type="button"
				data-testid="retry-btn"
				onclick={onRetry}
				class="w-full rounded bg-[#b92b27] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Retry Circuit
			</button>

			<button
				type="button"
				data-testid="results-menu-btn"
				onclick={onBackToMenu}
				class="w-full rounded border border-(--ka-hud-border) px-4 py-2 text-sm font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Back to Menu
			</button>

			<NextGameActions currentSlug="kerb-racing" />
		</div>
	</div>
</div>
