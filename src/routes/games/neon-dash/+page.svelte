<script lang="ts">
	import NeonDash from '#lib/games/neon-dash/ui/NeonDash.svelte';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { getGameBySlug } from '#lib/platform/game-catalog.js';
	import GameAccessGate from '#lib/platform/ui/GameAccessGate.svelte';

	const game = getGameBySlug('neon-dash')!;
</script>

<svelte:head><title>Neon Dash · Side Quest</title></svelte:head>

<GameAccessGate {game}>
	{#key authState.user?.id}
		<NeonDash owner={authState.user?.id ?? null} />
	{/key}
</GameAccessGate>
