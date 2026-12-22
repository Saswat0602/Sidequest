<script lang="ts">
	import { onDestroy, setContext, type Component } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import GameCrashFallback from '#lib/platform/ui/GameCrashFallback.svelte';

	let {
		component: GameComponent,
		owner,
		title,
		onFailure,
		onRetry
	}: {
		component: Component<{ owner: string | null }>;
		owner: string | null;
		title: string;
		onFailure: RuntimeFailureHandler;
		onRetry: () => void;
	} = $props();
	let active = true;
	let failed = $state(false);
	setContext<RuntimeFailureHandler>(GAME_RUNTIME_FAILURE, (error) => {
		if (!active) return;
		active = false;
		failed = true;
		onFailure(error);
	});
	onDestroy(() => {
		active = false;
	});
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
