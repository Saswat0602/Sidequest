<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';

	const isMaintenance = $derived(page.status === 503);
	const heading = $derived(
		isMaintenance
			? 'Temporarily Unavailable'
			: page.status === 404
				? 'Game Not Found'
				: 'Game Error'
	);
</script>

<svelte:head>
	<title>{heading} — Side Quest</title>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-(--ka-canvas) text-(--ka-ink)">
	<PortalHeader />

	<main
		data-testid="game-route-error"
		class="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-12 text-center"
	>
		<p class="text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase">
			{isMaintenance ? 'Maintenance Mode · HTTP 503' : `Error · HTTP ${page.status}`}
		</p>
		<h1 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h1>
		<p class="mt-3 text-sm leading-relaxed text-(--ka-ink-secondary)">
			{page.error?.message ?? 'This title cannot be launched right now. Please try again later.'}
		</p>
		<div class="mt-6 flex flex-wrap justify-center gap-3">
			<a
				href={resolve('/')}
				class="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-(--ka-cta-bg) px-5 py-2 text-xs font-semibold tracking-wider text-(--ka-cta-ink) uppercase hover:bg-(--ka-cta-hover)"
			>
				<svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
					<path
						d="M12.5 5 7.5 10l5 5"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span>Game Library</span>
			</a>
			<a
				href={resolve('/support')}
				class="inline-flex min-h-10 items-center justify-center rounded-lg border border-(--ka-border) bg-(--ka-surface) px-4 py-2 text-xs font-semibold text-(--ka-ink) hover:border-(--ka-border-strong)"
			>
				Help &amp; Support
			</a>
		</div>
	</main>
</div>
