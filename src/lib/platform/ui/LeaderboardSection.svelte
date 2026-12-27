<script lang="ts">
	import { onMount } from 'svelte';
	import { getLeaderboardGames } from '#lib/platform/game-catalog.js';

	interface Props {
		refreshNonce?: number;
		autoActivate?: boolean;
		showHeaderHeading?: boolean;
	}

	let { refreshNonce = 0, autoActivate = false, showHeaderHeading = true }: Props = $props();

	const leaderboardGames = getLeaderboardGames();

	let sectionEl = $state<HTMLElement | null>(null);
	let activated = $state(false);
	let tab = $state<string>('global');

	$effect.pre(() => {
		if (autoActivate) activated = true;
	});

	function selectTab(nextTab: string): void {
		tab = nextTab;
		activated = true;
	}

	onMount(() => {
		if (activated) return;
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
</script>

<section
	bind:this={sectionEl}
	id="leaderboards"
	data-testid="leaderboard-section"
	class="border-t border-(--ka-border) py-8"
	aria-label="Global and Game Leaderboards"
>
	<div class="flex flex-wrap items-end justify-between gap-3 border-b border-(--ka-border) pb-3">
		{#if showHeaderHeading}
			<div>
				<p
					class="font-mono text-[10px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase"
				>
					Rankings
				</p>
				<h2 class="mt-0.5 text-xl font-bold tracking-tight text-(--ka-ink)">Leaderboards</h2>
			</div>
		{/if}

		<div class="flex flex-wrap items-center gap-1 overflow-x-auto">
			<button
				type="button"
				data-testid="board-tab-global"
				onclick={() => selectTab('global')}
				class={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
					tab === 'global'
						? 'bg-(--ka-ink) text-(--ka-canvas)'
						: 'text-(--ka-ink-secondary) hover:bg-(--ka-subtle) hover:text-(--ka-ink)'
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
					class={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
						tab === game.slug
							? 'bg-(--ka-ink) text-(--ka-canvas)'
							: 'text-(--ka-ink-secondary) hover:bg-(--ka-subtle) hover:text-(--ka-ink)'
					}`}
				>
					{spec?.tabLabel ?? game.title}
				</button>
			{/each}
		</div>
	</div>

	<div class="mt-4 min-h-36 overflow-hidden">
		{#if activated}
			{#await import('#lib/platform/ui/LeaderboardPanel.svelte')}
				<div class="px-5 py-10 text-center text-xs text-(--ka-ink-muted)" role="status">
					Loading leaderboard...
				</div>
			{:then { default: LeaderboardPanel }}
				<LeaderboardPanel {leaderboardGames} {tab} {refreshNonce} />
			{/await}
		{:else}
			<div class="px-5 py-10 text-center text-xs text-(--ka-ink-muted)" role="status">
				Scroll into view or select a board to load rankings.
			</div>
		{/if}
	</div>
</section>
