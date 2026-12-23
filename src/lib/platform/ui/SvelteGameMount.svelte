<script lang="ts">
	import {
		mountPublications,
		type ShellPublications
	} from '#lib/platform/engine/mount-publications.js';
	import { onDestroy, setContext, type Component } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import GameCrashFallback from '#lib/platform/ui/GameCrashFallback.svelte';

	let {
		component: GameComponent,
		owner,
		publications,
		title,
		onFailure,
		onRetry
	}: {
		component: Component<{ owner: string | null }>;
		owner: string | null;
		publications: ShellPublications;
		title: string;
		onFailure: RuntimeFailureHandler;
		onRetry: () => void;
	} = $props();
	const mount = mountPublications({
		registerMetricsProvider: (provider) => publications.registerMetricsProvider?.(provider),
		registerShellBridge: (bridge) => publications.registerShellBridge?.(bridge) ?? (() => {})
	});
	setContext('sidequest:registerMetrics', mount.registerMetricsProvider);
	setContext('sidequest:shellBridge', mount.registerShellBridge);
	let failed = $state(false);
	setContext<RuntimeFailureHandler>(GAME_RUNTIME_FAILURE, (error) => {
		if (mount.signal.aborted) return;
		mount.dispose();
		failed = true;
		onFailure(error);
	});
	onDestroy(mount.dispose);
</script>

{#if failed}
	<GameCrashFallback
		message={`${title} stopped unexpectedly.`}
		retryLabel="Reload Game"
		{onRetry}
	/>
{:else}
	<GameComponent {owner} />
{/if}
