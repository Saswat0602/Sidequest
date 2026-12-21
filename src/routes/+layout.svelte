<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { initPlatformPreferences } from '#lib/platform/preferences.svelte.js';
	import { onSaveOutboxChange } from '#lib/platform/progression/save-outbox.js';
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
		void authState.retryPendingScores();
		const unsubscribe = onSaveOutboxChange(() => authState.updateSaveSyncStatus());
		void authState.retryPendingSaves();
		return unsubscribe;
	});
</script>

<svelte:window
	ononline={() => void authState.refresh()}
	onstorage={() => authState.updateSaveSyncStatus()}
/>

<svelte:head>
	<link rel="icon" type="image/svg+xml" href={favicon} />
	<meta name="theme-color" content="#121211" />
	<meta property="og:site_name" content="Side Quest" />
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary_large_image" />
	<title>Side Quest — Game Hub</title>
</svelte:head>

{@render children()}

{#if authState.saveSyncStatus !== 'clear'}
	<div
		class="fixed right-3 bottom-3 z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-3 border border-(--ka-border) bg-(--ka-surface) px-3 py-2 text-sm text-(--ka-ink)"
	>
		<span role="status" data-testid="save-sync-status">
			{authState.saveSyncStatus === 'memory-only'
				? 'Save is only available in this tab'
				: 'Cloud save pending'}
		</span>
		<button
			class="font-semibold underline underline-offset-3"
			onclick={() => void authState.retryPendingSaves()}
		>
			Retry
		</button>
	</div>
{/if}
