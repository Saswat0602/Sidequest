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

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader />

	<main
		data-testid="game-route-error"
		class="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-12 text-center"
	>
		<p class="text-[11px] font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
			{isMaintenance ? 'Maintenance Mode · HTTP 503' : `Error · HTTP ${page.status}`}
		</p>
		<h1 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h1>
		<p class="mt-3 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
			{page.error?.message ?? 'This title cannot be launched right now. Please try again later.'}
		</p>
		<div class="mt-6 flex flex-wrap justify-center gap-3">
			<a
				href={resolve('/')}
				class="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase hover:bg-[var(--ka-cta-hover)]"
			>
				← Back to Game Library
			</a>
			<a
				href={resolve('/support')}
				class="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-2 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
			>
				Help &amp; Support
			</a>
		</div>
	</main>
</div>
