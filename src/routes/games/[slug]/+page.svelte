<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { getGameBySlug, getPlayableGameBySlug } from '#lib/platform/game-catalog.js';
	import GameHead from '#lib/platform/ui/GameHead.svelte';
	import GameShell from '#lib/platform/ui/GameShell.svelte';

	const slug = $derived(page.params.slug ?? '');
	const game = $derived(getGameBySlug(slug));
	const playableGame = $derived(getPlayableGameBySlug(slug));
</script>

<GameHead game={playableGame} />

{#if playableGame}
	{#key playableGame.slug}
		<GameShell game={playableGame} />
	{/key}
{:else if game}
	<main
		data-testid="disabled-game-route"
		class="flex min-h-dvh w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] p-6 text-center text-[var(--ka-ink)]"
	>
		<h1 class="text-2xl font-bold">
			{game.status === 'coming-soon' ? 'Coming Soon' : 'Game Unavailable'}
		</h1>
		<p class="max-w-sm text-sm text-[var(--ka-ink-secondary)]">
			{game.title} is not playable right now.
		</p>
		<a
			href={resolve('/')}
			class="mt-2 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-2 text-xs font-semibold hover:bg-[var(--ka-surface-subtle)]"
		>
			← Back to Game Hub
		</a>
	</main>
{:else}
	<main
		data-testid="unknown-game-route"
		class="flex min-h-dvh w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] p-6 text-center text-[var(--ka-ink)]"
	>
		<h1 class="text-2xl font-bold">Game Not Found</h1>
		<p class="max-w-sm text-sm text-[var(--ka-ink-secondary)]">
			No registered title matched "{slug}" in the Side Quest catalog.
		</p>
		<a
			href={resolve('/')}
			class="mt-2 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-2 text-xs font-semibold hover:bg-[var(--ka-surface-subtle)]"
		>
			← Back to Game Hub
		</a>
	</main>
{/if}
