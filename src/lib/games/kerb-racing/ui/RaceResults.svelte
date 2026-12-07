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
	class="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
>
	<div
		class="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6 text-slate-100 shadow-2xl"
	>
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-bold tracking-[0.2em] text-red-400 uppercase">
				Level {track.levelNumber} Complete
			</span>
			<span
				class="rounded border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-300 uppercase"
			>
				{medalEarned === 'none' ? 'Finished' : `${medalEarned} Medal`}
			</span>
		</div>

		<h2 id="results-title" class="mt-1 text-2xl font-black text-white uppercase">
			{track.name}
		</h2>

		{#if isNewBest}
			<div
				class="mt-3 rounded-lg border border-emerald-400/40 bg-emerald-950/70 px-3 py-1.5 text-xs font-bold text-emerald-300"
			>
				NEW PERSONAL BEST LAP!
			</div>
		{/if}

		{#if unlockedTrackName}
			<div
				class="mt-2 rounded-lg border border-sky-400/40 bg-sky-950/70 px-3 py-1.5 text-xs font-bold text-sky-300"
			>
				UNLOCKED NEXT CIRCUIT: {unlockedTrackName.toUpperCase()}
			</div>
		{/if}

		<div
			class="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-slate-950/70 p-3.5"
		>
			<div>
				<div class="text-[11px] text-slate-400 uppercase">Best Lap</div>
				<div class="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
					{formatLapTime(summary.bestLapSeconds)}
				</div>
			</div>
			<div>
				<div class="text-[11px] text-slate-400 uppercase">Total Time</div>
				<div class="mt-0.5 font-mono text-lg font-bold text-slate-200 tabular-nums">
					{formatLapTime(summary.totalTimeSeconds)}
				</div>
			</div>
		</div>

		{#if summary.lapTimes.length > 0}
			<ul
				class="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-slate-950/50 p-2.5 text-xs"
			>
				{#each summary.lapTimes as lapTime, idx (idx)}
					<li class="flex justify-between font-mono text-slate-300 tabular-nums">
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
					class="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none"
				>
					Next Circuit
				</button>
			{/if}

			<button
				type="button"
				data-testid="retry-btn"
				onclick={onRetry}
				class="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
			>
				Retry Circuit
			</button>

			<button
				type="button"
				data-testid="results-menu-btn"
				onclick={onBackToMenu}
				class="w-full rounded-lg border border-white/15 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
			>
				Back to Menu
			</button>
		</div>
	</div>
</div>
