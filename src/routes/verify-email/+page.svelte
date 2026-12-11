<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';

	let status = $state<'loading' | 'verified' | 'error'>('loading');
	let handle = $state('');
	let message = $state('Confirming your verification link...');

	onMount(() => {
		const token = page.url.searchParams.get('token') ?? '';
		if (token && typeof window !== 'undefined') {
			window.history.replaceState(window.history.state, '', '/verify-email');
		}
		if (!token) {
			status = 'error';
			message = 'Verification link token is missing.';
			return;
		}
		void fetch('/api/auth/verify-email/confirm', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token })
		})
			.then(async (res) => {
				const data = (await res.json()) as { ok?: boolean; handle?: string; error?: string };
				if (!res.ok || !data.ok) {
					status = 'error';
					message = data.error ?? 'Unable to verify email.';
					return;
				}
				handle = data.handle ?? '';
				status = 'verified';
				message = 'Your email address is verified.';
				await authState.refresh();
			})
			.catch(() => {
				status = 'error';
				message = 'Network error while verifying your email.';
			});
	});
</script>

<svelte:head>
	<title>Email Verification — Side Quest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader currentPath="/auth" />

	<main class="mx-auto w-full max-w-xl flex-1 px-4 py-16 sm:px-8">
		<p class="text-xs font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
			Account Security
		</p>
		<h1 class="mt-2 text-2xl font-bold tracking-tight">
			{#if status === 'verified'}
				Email Verified
			{:else if status === 'error'}
				Verification Unavailable
			{:else}
				Verifying Email
			{/if}
		</h1>
		<p class="mt-3 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
			{#if handle}<strong class="text-[var(--ka-ink)]">{handle}</strong> —
			{/if}{message}
		</p>

		<div class="mt-8 flex flex-wrap gap-3 border-t border-[var(--ka-border)] pt-6">
			<a
				href={resolve('/profile')}
				class="rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase hover:bg-[var(--ka-cta-hover)]"
			>
				Open Profile →
			</a>
			<a
				href={resolve('/')}
				class="rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--ka-ink)] hover:border-[var(--ka-border-strong)]"
			>
				Back to Hub
			</a>
		</div>
	</main>
</div>
