<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getNextPlayableGame, getRandomOtherGame } from '#lib/platform/game-catalog.js';

	interface Props {
		currentSlug: string;
	}

	let { currentSlug }: Props = $props();

	const nextGame = $derived(getNextPlayableGame(currentSlug));

	function launchNext(event: MouseEvent): void {
		if (!nextGame) return;
		if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
		void goto(resolve('/games/[slug]', { slug: nextGame.slug }));
	}

	function launchRandom(event: MouseEvent): void {
		if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
		const target = getRandomOtherGame(currentSlug);
		if (target) {
			void goto(resolve('/games/[slug]', { slug: target.slug }));
		}
	}
</script>

{#if nextGame}
	<div
		data-testid="next-game-actions"
		class="mt-3 grid grid-cols-1 gap-2 border-t border-(--ka-border) pt-3 sm:grid-cols-2"
	>
		<button
			type="button"
			data-testid="play-next-game-btn"
			onclick={launchNext}
			class="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-1.5 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
		>
			Play Next: {nextGame.title} →
		</button>
		<button
			type="button"
			data-testid="random-game-btn"
			onclick={launchRandom}
			class="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-(--ka-border) bg-(--ka-surface) px-3 py-1.5 text-xs font-semibold text-(--ka-ink-secondary) transition-colors hover:border-(--ka-border-strong) hover:text-(--ka-ink)"
		>
			Random Game ↻
		</button>
	</div>
{/if}
