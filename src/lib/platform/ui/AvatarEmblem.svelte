<script lang="ts">
	import { GAME_ACCENT_PRESETS, type GameAccentPresetId } from '#lib/platform/game-catalog.js';
	import type { AvatarEmblemId } from '#lib/platform/profile/types.js';

	interface Props {
		emblem?: AvatarEmblemId;
		accent?: GameAccentPresetId;
		size?: 'sm' | 'md' | 'lg';
	}

	let { emblem = 'apex', accent = 'crimson', size = 'sm' }: Props = $props();

	const accentHex = $derived((GAME_ACCENT_PRESETS[accent] ?? GAME_ACCENT_PRESETS.crimson).accent);
	const sizeClass = $derived(size === 'lg' ? 'h-14 w-14' : size === 'md' ? 'h-9 w-9' : 'h-6 w-6');
</script>

<span
	class={`inline-flex shrink-0 items-center justify-center rounded-lg text-white ${sizeClass}`}
	style={`background-color: ${accentHex};`}
	aria-hidden="true"
>
	<svg viewBox="0 0 24 24" class="h-3/5 w-3/5" fill="none">
		{#if emblem === 'bolt'}
			<path d="M13 3L5 14h6l-1 7 8-11h-6l1-7Z" fill="currentColor" />
		{:else if emblem === 'orbit'}
			<circle cx="12" cy="12" r="4" fill="currentColor" />
			<ellipse
				cx="12"
				cy="12"
				rx="9"
				ry="4.2"
				transform="rotate(-24 12 12)"
				stroke="currentColor"
				stroke-width="2"
			/>
		{:else if emblem === 'prism'}
			<polygon points="12,3 21,19 3,19" stroke="currentColor" stroke-width="2.2" />
			<line x1="12" y1="3" x2="12" y2="19" stroke="currentColor" stroke-width="1.6" />
		{:else if emblem === 'paddle'}
			<rect x="4" y="6" width="3" height="12" rx="1.5" fill="currentColor" />
			<rect x="17" y="6" width="3" height="12" rx="1.5" fill="currentColor" />
			<circle cx="12" cy="12" r="2.6" fill="currentColor" />
		{:else if emblem === 'dash'}
			<rect x="6" y="7" width="10" height="10" rx="2" fill="currentColor" />
			<polygon points="15,17 20,17 17.5,12" fill="currentColor" />
		{:else}
			<path d="M4 18 L11 6 L15 6 L8 18 Z" fill="currentColor" />
			<path d="M12.5 18 L16.5 11 L20 11 L16 18 Z" fill="currentColor" opacity="0.65" />
		{/if}
	</svg>
</span>
