<script lang="ts">
	import NextGameActions from '#lib/platform/ui/NextGameActions.svelte';
	import type { Match } from '../game/match.js';
	import type { CupTier } from '../progression/state.js';

	interface Props {
		match: Match;
		score: readonly [number, number];
		best: number;
		opponent: string;
		activePlayType: 'solo' | 'duo' | 'cup';
		completedCupTier: CupTier;
		onRematch: () => void;
		onCupNext: () => void;
		onCupRetry: () => void;
		onCupReset: () => void;
		onSetup: () => void;
	}

	let {
		match,
		score,
		best,
		opponent,
		activePlayType,
		completedCupTier,
		onRematch,
		onCupNext,
		onCupRetry,
		onCupReset,
		onSetup
	}: Props = $props();

	const won = $derived(match.winner === 0);
	const isCup = $derived(activePlayType === 'cup');
	const isCupChampion = $derived(isCup && won && completedCupTier === 2);
	const nextTierLabel = $derived(completedCupTier === 0 ? 'Next Tier: Pro' : 'Next Tier: Overlord');

	const headline = $derived(
		isCupChampion ? 'Cup Champion' : won ? 'Player 1 wins' : `${opponent} wins`
	);

	const subline = $derived(
		isCup
			? `Tier ${completedCupTier + 1}/3 · ${score[0]} – ${score[1]} · Best rally ${best}`
			: `${score[0]} – ${score[1]} · Best rally ${best}`
	);

	const stats = $derived.by(() => {
		const rows = [
			{ label: 'Total Hits', value: match.hits },
			{ label: 'Smash Hits', value: match.smashHits },
			{ label: 'Smash Aces', value: match.smashAces },
			{ label: 'Shield Saves', value: match.shieldSaves },
			{ label: 'Longest Rally', value: match.best }
		];
		if (match.settings.rules === 'overdrive') {
			rows.push({ label: 'Power Hits', value: match.powerHits });
		}
		return rows;
	});

	function blurAndRun(event: MouseEvent, fn: () => void): void {
		if (event.currentTarget instanceof HTMLButtonElement) {
			event.currentTarget.blur();
		}
		fn();
	}
</script>

<div
	class="pong-overlay pong-overlay-result"
	role="dialog"
	aria-modal="true"
	aria-labelledby="pong-result-title"
>
	<div class="pong-dialog pong-result-panel w-full max-w-lg text-left">
		<div class="flex flex-wrap items-baseline justify-between gap-2 pb-2.5">
			<div>
				{#if isCup}
					<p class="text-[0.7rem] font-semibold tracking-wider text-(--ka-ink-secondary) uppercase">
						Arcade Cup · {isCupChampion ? 'Complete' : `Tier ${completedCupTier + 1} of 3`}
					</p>
				{/if}
				<h2 id="pong-result-title" class="text-xl font-bold tracking-tight text-(--ka-ink)">
					{headline}
				</h2>
			</div>
			<p class="text-xs font-medium text-(--ka-ink-secondary) tabular-nums">
				{subline}
			</p>
		</div>

		<dl class="grid grid-cols-2 gap-x-4 border-t border-(--ka-border) py-2 sm:grid-cols-3">
			{#each stats as stat (stat.label)}
				<div
					class="flex items-baseline justify-between border-b border-(--ka-border) py-1.5 sm:block sm:border-b-0"
				>
					<dt class="text-[0.7rem] font-medium text-(--ka-ink-secondary)">{stat.label}</dt>
					<dd class="text-sm font-bold text-(--ka-ink) tabular-nums">{stat.value}</dd>
				</div>
			{/each}
		</dl>

		<div class="pong-dialog-actions border-t border-(--ka-border) pt-3">
			{#if isCup}
				{#if won && completedCupTier < 2}
					<button
						type="button"
						class="pong-start"
						data-testid="pong-cup-next"
						onclick={(e) => blurAndRun(e, onCupNext)}
					>
						{nextTierLabel}
					</button>
				{:else if isCupChampion}
					<button
						type="button"
						class="pong-start"
						data-testid="pong-cup-reset"
						onclick={(e) => blurAndRun(e, onCupReset)}
					>
						New Arcade Cup
					</button>
				{:else}
					<button
						type="button"
						class="pong-start"
						data-testid="pong-cup-retry"
						onclick={(e) => blurAndRun(e, onCupRetry)}
					>
						Retry Tier
					</button>
				{/if}
			{:else}
				<button type="button" class="pong-start" onclick={(e) => blurAndRun(e, onRematch)}>
					Rematch
				</button>
			{/if}
			<button type="button" class="pong-switch" onclick={(e) => blurAndRun(e, onSetup)}>
				Match setup
			</button>
		</div>

		<NextGameActions currentSlug="ping-pong" />
	</div>
</div>
