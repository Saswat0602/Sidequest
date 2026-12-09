<script lang="ts">
	import GameAccessGate from '#lib/platform/ui/GameAccessGate.svelte';
	import { getGameBySlug } from '#lib/platform/game-catalog.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import PongGame from '#lib/games/ping-pong/ui/PongGame.svelte';
	const game = getGameBySlug('ping-pong')!;
</script>

<svelte:head><title>Ping Pong · Side Quest</title></svelte:head>
<GameAccessGate {game}>
	{#key authState.user?.id}<PongGame owner={authState.user?.id ?? null} />{/key}
</GameAccessGate>
