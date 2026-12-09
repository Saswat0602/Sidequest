<script lang="ts">
	import { getGameBySlug } from '#lib/platform/game-catalog.js';
	import GameShell from '#lib/platform/ui/GameShell.svelte';

	const game = getGameBySlug('kerb-racing')!;
</script>

<svelte:head>
	<title>Kerb Racing — Side Quest</title>
</svelte:head>

<GameShell {game} />
