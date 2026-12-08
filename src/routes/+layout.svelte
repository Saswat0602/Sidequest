<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { initThemeMode } from '#lib/platform/theme.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		initThemeMode();
	});
</script>

<svelte:window ononline={() => void authState.refresh()} />

<svelte:head>
	<link rel="icon" type="image/svg+xml" href={favicon} />
	<meta name="theme-color" content="#f5f5f2" />
	<title>Side Quest — Game Hub</title>
</svelte:head>

{@render children()}
