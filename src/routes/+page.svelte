<script lang="ts">
	import { page } from '$app/state';
	import GameHub from '#lib/platform/ui/GameHub.svelte';

	const canonicalUrl = $derived(`${page.url.origin}/`);
	const ogImageUrl = $derived(`${page.url.origin}/og/hub.png`);
</script>

<svelte:head>
	<title>Side Quest — Game Hub</title>
	<meta
		name="description"
		content="Precision browser games built with deterministic 60 Hz physics, low-latency controls, and zero downloads."
	/>
	<link rel="canonical" href={canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={canonicalUrl} />
	<meta property="og:title" content="Side Quest — Game Hub" />
	<meta
		property="og:description"
		content="Precision browser games built with deterministic 60 Hz physics, low-latency controls, and zero downloads."
	/>
	<meta property="og:image" content={ogImageUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Side Quest — Game Hub" />
	<meta name="twitter:image" content={ogImageUrl} />
</svelte:head>

<main class="min-h-dvh w-full">
	<GameHub />
</main>
