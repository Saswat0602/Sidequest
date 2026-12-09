<script lang="ts">
	import GameHub from '#lib/platform/ui/GameHub.svelte';
</script>

<svelte:head>
	<title>Side Quest — Game Hub</title>
	<meta
		name="description"
		content="Precision browser games built with deterministic 60 Hz physics, low-latency controls, and zero downloads."
	/>
	<meta property="og:title" content="Side Quest — Game Hub" />
	<meta
		property="og:description"
		content="Precision browser games built with deterministic 60 Hz physics, low-latency controls, and zero downloads."
	/>
	<meta property="og:image" content="/og/hub.png" />
	<meta name="twitter:title" content="Side Quest — Game Hub" />
	<meta name="twitter:image" content="/og/hub.png" />
</svelte:head>

<main class="min-h-dvh w-full">
	<GameHub />
</main>
