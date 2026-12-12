<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { initPlatformPreferences } from '#lib/platform/preferences.svelte.js';
	import { initThemeMode } from '#lib/platform/theme.svelte.js';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	$effect.pre(() => {
		authState.hydrateFromLayout(data.auth);
	});

	onMount(() => {
		initThemeMode();
		initPlatformPreferences();
		authState.syncGuestSessionFlag();
	});
</script>

<svelte:window ononline={() => void authState.refresh()} />

<svelte:head>
	<link rel="icon" type="image/svg+xml" href={favicon} />
	<meta name="theme-color" content="#f5f5f2" />
	<meta property="og:site_name" content="Side Quest" />
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary_large_image" />
	<title>Side Quest — Game Hub</title>
</svelte:head>

{@render children()}
