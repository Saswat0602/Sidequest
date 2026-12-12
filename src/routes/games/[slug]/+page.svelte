<script lang="ts">
	import type { PageProps } from './$types';
	import GameHead from '#lib/platform/ui/GameHead.svelte';
	import GameShell from '#lib/platform/ui/GameShell.svelte';

	let { data }: PageProps = $props();
</script>

<GameHead game={data.game} />

{#key data.game.slug}
	<GameShell game={data.game} />
{/key}
