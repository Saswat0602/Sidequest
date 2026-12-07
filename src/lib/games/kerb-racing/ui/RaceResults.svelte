<script lang="ts">
	import {
		formatLapTime,
		type SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type { MedalTier } from '#lib/games/kerb-racing/progression/types.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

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
	role="dialog"
	aria-modal="true"
	aria-labelledby="results-title"
	data-testid="race-results"
	class="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0c0b]/75 p-4 backdrop-blur-md"
>
	<div
		class="w-full max-w-md rounded-xl border border-white/12 bg-[#1c1c1a] p-6 text-[#f4f4f1] shadow-2xl"
	>
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-semibold tracking-[0.18em] text-[#e05a55] uppercase">
				Level {track.levelNumber} Complete
			</span>
			<span
				class="rounded border border-white/14 bg-[#252522] px-2 py-0.5 text-xs font-semibold text-[#e6e6e1] uppercase"
			>
				{medalEarned === 'none' ? 'Finished' : `${medalEarned} Medal`}
			</span>
		</div>

		<h2 id="results-title" class="mt-1 text-2xl font-bold text-white uppercase">
			{track.name}
		</h2>

		{#if isNewBest}
			<div
				class="mt-3 rounded-lg border border-[#5eaa82]/40 bg-[#16261e] px-3 py-1.5 text-xs font-semibold text-[#86cba6]"
			>
				NEW PERSONAL BEST LAP
			</div>
		{/if}

		{#if unlockedTrackName}
			<div
				class="mt-2 rounded-lg border border-white/14 bg-[#252522] px-3 py-1.5 text-xs font-semibold text-[#f4f4f1]"
			>
				UNLOCKED NEXT CIRCUIT: {unlockedTrackName.toUpperCase()}
			</div>
		{/if}

		<div class="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-[#141413] p-3.5">
			<div>
				<div class="text-[11px] text-[#a1a19a] uppercase">Best Lap</div>
				<div class="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
					{formatLapTime(summary.bestLapSeconds)}
				</div>
			</div>
			<div>
				<div class="text-[11px] text-[#a1a19a] uppercase">Total Time</div>
				<div class="mt-0.5 font-mono text-lg font-bold text-[#d6d6d0] tabular-nums">
					{formatLapTime(summary.totalTimeSeconds)}
				</div>
			</div>
		</div>

		{#if summary.lapTimes.length > 0}
			<ul
				class="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-[#141413]/75 p-2.5 text-xs"
			>
				{#each summary.lapTimes as lapTime, idx (idx)}
					<li class="flex justify-between font-mono text-[#d6d6d0] tabular-nums">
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
					class="w-full rounded-lg bg-[#f4f4f1] px-4 py-2.5 text-sm font-bold text-[#141413] transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
				>
					Next Circuit
				</button>
			{/if}

			<button
				type="button"
				data-testid="retry-btn"
				onclick={onRetry}
				class="w-full rounded-lg bg-[#b92b27] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				Retry Circuit
			</button>

			<button
				type="button"
				data-testid="results-menu-btn"
				onclick={onBackToMenu}
				class="w-full rounded-lg border border-white/14 bg-[#252522] px-4 py-2 text-sm font-semibold text-[#f4f4f1] transition-colors hover:bg-[#2f2f2b] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				Back to Menu
			</button>
		</div>
	</div>
</div>
