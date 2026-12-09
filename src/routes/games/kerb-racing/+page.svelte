<script lang="ts">
	import { getGameBySlug } from '#lib/platform/game-catalog.js';
	import GameHead from '#lib/platform/ui/GameHead.svelte';
	import GameShell from '#lib/platform/ui/GameShell.svelte';

	const game = getGameBySlug('kerb-racing')!;
</script>

<GameHead {game} />

<GameShell {game} />
