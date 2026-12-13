<script lang="ts">
	interface Props {
		busy?: boolean;
		onBackToLogin: () => void;
	}

	let { busy = $bindable(false), onBackToLogin }: Props = $props();

	let recoveryIdentifier = $state('');
	let recoveryNotice = $state<string | null>(null);
	let recoveryError = $state<string | null>(null);

	async function handleForgotSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		recoveryNotice = null;
		recoveryError = null;
		busy = true;
		try {
			const res = await fetch('/api/auth/forgot-password', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ identifier: recoveryIdentifier })
			});
			const data = (await res.json()) as { message?: string; error?: string };
			if (!res.ok) {
				recoveryError = data.error ?? 'Unable to request password reset.';
				return;
			}
			recoveryNotice =
				data.message ?? 'If an account with a linked email exists, a reset link has been sent.';
		} catch {
			recoveryError = 'Unable to reach server.';
		} finally {
			busy = false;
		}
	}
</script>

<form class="mt-4 space-y-3" onsubmit={handleForgotSubmit}>
	<p class="text-xs leading-relaxed text-[var(--ka-ink-secondary)]">
		Enter your player handle or linked email address to receive a password reset link.
	</p>
	{#if recoveryError}
		<p role="alert" class="border-l-2 border-[#b92b27] pl-3 text-xs text-[var(--ka-warn-ink)]">
			{recoveryError}
		</p>
	{/if}
	{#if recoveryNotice}
		<p
			role="status"
			class="border-l-2 border-[var(--ka-sage-border)] pl-3 text-xs text-[var(--ka-sage-ink)]"
		>
			{recoveryNotice}
		</p>
	{/if}
	<div>
		<label for="recovery-identifier" class="block text-xs font-semibold text-[var(--ka-ink)]">
			Handle or Email
		</label>
		<input
			id="recovery-identifier"
			type="text"
			required
			bind:value={recoveryIdentifier}
			placeholder="apex_driver or you@example.com"
			class="mt-1 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-canvas)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
		/>
	</div>
	<button
		type="submit"
		data-testid="forgot-submit-btn"
		disabled={busy}
		class="w-full rounded-lg bg-[var(--ka-cta-bg)] px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase transition-colors hover:bg-[var(--ka-cta-hover)] disabled:opacity-50"
	>
		{busy ? 'Sending...' : 'Send Reset Link'}
	</button>
	<button
		type="button"
		onclick={() => {
			recoveryError = null;
			recoveryNotice = null;
			onBackToLogin();
		}}
		class="w-full cursor-pointer text-center text-xs font-medium text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
	>
		← Back to Sign In
	</button>
</form>
