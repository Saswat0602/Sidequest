<script lang="ts">
	import { getGameBySlug } from '#lib/platform/game-catalog.js';
	import GameShell from '#lib/platform/ui/GameShell.svelte';

	const game = getGameBySlug('neon-dash')!;
</script>

<svelte:head><title>Neon Dash · Side Quest</title></svelte:head>

<GameShell {game} />
