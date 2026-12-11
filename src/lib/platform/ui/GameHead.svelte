<script lang="ts">
	import { page } from '$app/state';
	import type { GameManifest } from '#lib/platform/game-catalog.js';

	interface Props {
		game?: GameManifest | null;
	}

	let { game = null }: Props = $props();

	const title = $derived(game ? `${game.title} — Side Quest` : 'Game Not Found — Side Quest');
	const description = $derived(
		game ? game.tagline : 'Explore precision browser games on Side Quest.'
	);
	const canonicalUrl = $derived(`${page.url.origin}${game ? game.route : page.url.pathname}`);
	const ogImageUrl = $derived(`${page.url.origin}${game ? game.ogImage : '/og/hub.png'}`);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={canonicalUrl} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={ogImageUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:image" content={ogImageUrl} />
</svelte:head>
