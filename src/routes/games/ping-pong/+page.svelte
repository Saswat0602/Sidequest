<script lang="ts">
	import { getGameBySlug } from '#lib/platform/game-catalog.js';
	import GameShell from '#lib/platform/ui/GameShell.svelte';

	const game = getGameBySlug('ping-pong')!;
</script>

<svelte:head><title>Ping Pong · Side Quest</title></svelte:head>

<GameShell {game} />
