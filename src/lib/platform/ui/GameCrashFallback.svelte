<script lang="ts">
	import { resolve } from '$app/paths';

	interface Props {
		message: string;
		retryLabel: string;
		overlay?: boolean;
		onRetry: () => void;
	}

	let { message, retryLabel, overlay = false, onRetry }: Props = $props();

	const containerClass = $derived(
		overlay
			? 'absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)]/95 p-6 text-center text-[var(--ka-ink)]'
			: 'flex h-full min-h-[60vh] w-full flex-col items-center justify-center gap-3 bg-[var(--ka-canvas)] p-6 text-center text-[var(--ka-ink)]'
	);
</script>

<div role="alert" data-testid="game-crash-fallback" class={containerClass}>
	<p class="text-sm font-semibold">{message}</p>
	<div class="flex flex-wrap justify-center gap-2">
		<button
			type="button"
			data-testid="game-crash-retry"
			onclick={onRetry}
			class="min-h-9 cursor-pointer rounded-lg bg-[var(--ka-cta-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--ka-cta-ink)] hover:bg-[var(--ka-cta-hover)]"
		>
			{retryLabel}
		</button>
		<a
			href={resolve('/')}
			data-testid="game-crash-hub"
			class="inline-flex min-h-9 items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-1.5 text-xs font-semibold hover:border-[var(--ka-border-strong)]"
		>
			Back to Hub
		</a>
	</div>
</div>
