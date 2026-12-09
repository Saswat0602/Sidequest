<script lang="ts">
	import type { GameManifest } from '#lib/platform/game-catalog.js';

	interface Props {
		game: GameManifest | null;
	}

	let { game }: Props = $props();

	const title = $derived(game ? `${game.title} — Side Quest` : 'Game Not Found · Side Quest');
	const description = $derived(
		game
			? `${game.tagline} (${game.genre})`
			: 'Precision browser games, built to run smooth on Side Quest.'
	);
	const image = $derived(game ? game.ogImage : '/og/hub.png');
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={image} />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
</svelte:head>
