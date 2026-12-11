<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';

	let token = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let submitting = $state(false);
	let errorText = $state<string | null>(null);
	let completed = $state(false);

	onMount(() => {
		token = page.url.searchParams.get('token') ?? '';
		if (token && typeof window !== 'undefined') {
			window.history.replaceState(window.history.state, '', '/reset-password');
		}
	});

	async function handleReset(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		errorText = null;
		if (!token) {
			errorText = 'Password reset token is missing.';
			return;
		}
		if (newPassword !== confirmPassword) {
			errorText = 'Passwords do not match.';
			return;
		}
		submitting = true;
		try {
			const res = await fetch('/api/auth/reset-password', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ token, newPassword })
			});
			const data = (await res.json()) as { ok?: boolean; error?: string };
			if (!res.ok || !data.ok) {
				errorText = data.error ?? 'Unable to reset password.';
				return;
			}
			completed = true;
			newPassword = '';
			confirmPassword = '';
		} catch {
			errorText = 'Network error while resetting password.';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Reset Password — Side Quest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader currentPath="/auth" />

	<main class="mx-auto w-full max-w-md flex-1 px-4 py-16 sm:px-8">
		<p class="text-xs font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
			Account Recovery
		</p>
		<h1 class="mt-2 text-2xl font-bold tracking-tight">Choose a New Password</h1>

		{#if completed}
			<p class="mt-3 text-sm leading-relaxed text-[var(--ka-sage-ink)]">
				Your password has been updated cleanly and active sessions were refreshed. You can sign in
				from the hub now.
			</p>
			<div class="mt-6">
				<a
					href={resolve('/')}
					class="inline-flex rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase hover:bg-[var(--ka-cta-hover)]"
				>
					Return to Hub →
				</a>
			</div>
		{:else}
			{#if errorText}
				<p
					role="alert"
					class="mt-4 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-[var(--ka-warn-ink)]"
				>
					{errorText}
				</p>
			{/if}

			<form class="mt-6 space-y-4" onsubmit={handleReset}>
				<div>
					<label for="reset-new-pw" class="block text-xs font-semibold">New Password</label>
					<input
						id="reset-new-pw"
						type="password"
						required
						minlength={8}
						maxlength={128}
						bind:value={newPassword}
						class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
					/>
				</div>

				<div>
					<label for="reset-confirm-pw" class="block text-xs font-semibold">Confirm Password</label>
					<input
						id="reset-confirm-pw"
						type="password"
						required
						minlength={8}
						maxlength={128}
						bind:value={confirmPassword}
						class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm focus:border-[var(--ka-border-strong)] focus:outline-none"
					/>
				</div>

				<button
					type="submit"
					disabled={submitting}
					class="w-full cursor-pointer rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase hover:bg-[var(--ka-cta-hover)] disabled:opacity-50"
				>
					{submitting ? 'Updating...' : 'Set New Password'}
				</button>
			</form>
		{/if}
	</main>
</div>
