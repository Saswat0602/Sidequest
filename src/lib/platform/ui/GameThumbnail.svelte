<script lang="ts">
	import type { GameManifest } from '#lib/platform/game-catalog.js';

	interface Props {
		game: GameManifest;
	}

	let { game }: Props = $props();
	let fallbackActive = $state(false);
	let imgEl = $state<HTMLImageElement | null>(null);

	const thumbnailUrl = $derived(fallbackActive ? '/thumbnails/default.svg' : game.thumbnailSrc);

	$effect(() => {
		const el = imgEl;
		if (!el) return;
		const triggerFallback = (): void => {
			fallbackActive = true;
		};
		if (el.complete && el.naturalWidth === 0) {
			triggerFallback();
		}
		el.addEventListener('error', triggerFallback);
		return () => {
			el.removeEventListener('error', triggerFallback);
		};
	});
</script>

<div
	class="relative aspect-[20/9] w-full overflow-hidden rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)]"
	style={`--thumb-accent: ${game.theme.accent};`}
	aria-hidden="true"
>
	<img
		bind:this={imgEl}
		src={thumbnailUrl}
		alt=""
		width="400"
		height="180"
		loading="lazy"
		decoding="async"
		class="h-full w-full object-cover"
	/>
</div>
