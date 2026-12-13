<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import KeycapBadges from '#lib/platform/ui/KeycapBadges.svelte';

	interface Props {
		game: GameManifest;
		screenShake: boolean;
		onToggleScreenShake: () => void;
		onClose: () => void;
	}

	let { game, screenShake, onToggleScreenShake, onClose }: Props = $props();
</script>

<div
	data-testid="shell-controls-overlay"
	role="region"
	aria-label={`${game.title} controls`}
	class="border-t border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-3 sm:px-5"
>
	<div class="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4">
		<div class="space-y-1.5">
			<p class="text-[11px] font-semibold tracking-[0.14em] text-[var(--ka-ink-muted)] uppercase">
				{game.title} Controls
			</p>
			<KeycapBadges bindings={game.controls} />
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<KeycapBadges
				compact
				bindings={[
					{ keys: ['P'], action: 'Pause' },
					{ keys: ['R'], action: 'Restart' },
					{ keys: ['M'], action: 'Mute' },
					{ keys: ['F'], action: 'Fullscreen' }
				]}
			/>

			<button
				type="button"
				data-testid="shell-shake-toggle"
				aria-pressed={screenShake}
				onclick={(e) => {
					e.currentTarget.blur();
					onToggleScreenShake();
				}}
				class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-3 py-1 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
			>
				<span>Screen Shake:</span>
				<strong>{screenShake ? 'On' : 'Off'}</strong>
			</button>

			<a
				href={resolve('/support')}
				class="inline-flex min-h-8 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
			>
				Help &amp; Support →
			</a>

			<button
				type="button"
				onclick={(e) => {
					e.currentTarget.blur();
					onClose();
				}}
				class="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
			>
				Close
			</button>
		</div>
	</div>
</div>
