<script lang="ts">
	import { resolve } from '$app/paths';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';

	interface Props {
		open: boolean;
		launchGateMode?: boolean;
		nextRoute?: string;
		onClose: () => void;
		onAuthenticated?: () => void;
		onPlayAsGuest?: () => void;
	}

	let {
		open,
		launchGateMode = false,
		nextRoute = '/',
		onClose,
		onAuthenticated,
		onPlayAsGuest
	}: Props = $props();

	let mode = $state<'login' | 'register' | 'forgot'>('login');
	let handle = $state('');
	let email = $state('');
	let password = $state('');
	let recoveryIdentifier = $state('');
	let recoveryNotice = $state<string | null>(null);
	let recoveryError = $state<string | null>(null);
	let recoveryBusy = $state(false);
	let googleHint = $state<string | null>(null);
	let ageAndTermsConfirmed = $state(false);

	function activateUnder13Guest(): void {
		authState.error = null;
		googleHint = null;
		if (onPlayAsGuest) {
			onPlayAsGuest();
			return;
		}
		authState.activateGuestSession();
		onClose();
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		googleHint = null;
		if (mode === 'register' && !ageAndTermsConfirmed) {
			authState.error =
				'Confirm you are at least 13 years old and accept the Terms & Privacy Policy.';
			return;
		}
		const ok = await authState.submitCredentials(
			mode === 'register' ? 'register' : 'login',
			handle,
			password,
			email,
			mode === 'register'
				? { ageConfirmed: ageAndTermsConfirmed, termsAccepted: ageAndTermsConfirmed }
				: {}
		);
		if (ok) {
			password = '';
			email = '';
			ageAndTermsConfirmed = false;
			onAuthenticated?.();
			onClose();
		}
	}

	async function handleForgotSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		recoveryNotice = null;
		recoveryError = null;
		recoveryBusy = true;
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
			recoveryBusy = false;
		}
	}

	function handleGoogleClick(): void {
		if (mode === 'register' && !ageAndTermsConfirmed) {
			googleHint =
				'Please check the 13+ age & Terms confirmation above before creating a Google-linked account.';
			return;
		}
		if (!authState.online) {
			googleHint = 'Cloud sign-in is temporarily unavailable. Continue as Guest for this session.';
			return;
		}
		if (!authState.googleEnabled) {
			googleHint =
				'Google sign-in is currently unavailable. Sign in with an Arcade Handle or continue as Guest.';
			return;
		}
		const consentQuery = ageAndTermsConfirmed ? '&consent=1' : '';
		window.location.href = `/api/auth/google?next=${encodeURIComponent(nextRoute)}${consentQuery}`;
	}
</script>

{#if open}
	<div
		use:trapFocus={{
			onEscape: () => {
				if (!authState.loading && !recoveryBusy) onClose();
			}
		}}
		tabindex="-1"
		role="dialog"
		aria-modal="true"
		aria-labelledby="auth-modal-title"
		data-testid="auth-modal"
		class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ka-hud-scrim)] p-4 backdrop-blur-sm"
	>
		<div
			class="w-full max-w-md rounded-xl border border-[var(--ka-border)] bg-[var(--ka-surface)] p-6 text-[var(--ka-ink)] shadow-2xl"
		>
			<div class="flex items-start justify-between gap-3">
				<div>
					<p
						class="text-[11px] font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase"
					>
						Side Quest Account
					</p>
					<h2 id="auth-modal-title" class="mt-1 text-xl font-bold text-[var(--ka-ink)]">
						{#if mode === 'register'}
							Create Arcade Handle
						{:else if mode === 'forgot'}
							Reset Password
						{:else}
							Sign In to Sync Progress
						{/if}
					</h2>
				</div>
				<button
					type="button"
					data-testid="auth-close-btn"
					aria-label="Close sign in dialog"
					onclick={onClose}
					class="rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
				>
					Close
				</button>
			</div>

			<div
				class="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] p-1"
			>
				<button
					type="button"
					data-testid="auth-tab-login"
					onclick={() => {
						mode = 'login';
						authState.error = null;
					}}
					class={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
						mode === 'login' || mode === 'forgot'
							? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
							: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
					}`}
				>
					Sign In
				</button>
				<button
					type="button"
					data-testid="auth-tab-register"
					onclick={() => {
						mode = 'register';
						authState.error = null;
					}}
					class={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
						mode === 'register'
							? 'bg-[var(--ka-surface)] text-[var(--ka-ink)] shadow-xs'
							: 'text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]'
					}`}
				>
					Create Account
				</button>
			</div>

			{#if !authState.online}
				<p class="mt-3 border-l-2 border-[#b92b27] pl-3 text-xs text-[var(--ka-warn-ink)]">
					Cloud database is currently offline — local guest saves remain active.
				</p>
			{/if}

			{#if authState.error}
				<p
					role="alert"
					class="mt-3 border-l-2 border-[#b92b27] pl-3 text-xs text-[var(--ka-warn-ink)]"
				>
					{authState.error}
				</p>
			{/if}

			{#if googleHint}
				<p
					class="mt-3 border-l-2 border-[var(--ka-border-strong)] pl-3 text-xs text-[var(--ka-ink-secondary)]"
				>
					{googleHint}
				</p>
			{/if}

			{#if mode === 'forgot'}
				<form class="mt-4 space-y-3" onsubmit={handleForgotSubmit}>
					<p class="text-xs leading-relaxed text-[var(--ka-ink-secondary)]">
						Enter your player handle or linked email address to receive a password reset link.
					</p>
					{#if recoveryError}
						<p
							role="alert"
							class="border-l-2 border-[#b92b27] pl-3 text-xs text-[var(--ka-warn-ink)]"
						>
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
						<label
							for="recovery-identifier"
							class="block text-xs font-semibold text-[var(--ka-ink)]"
						>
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
						disabled={recoveryBusy}
						class="w-full rounded-lg bg-[var(--ka-cta-bg)] px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase transition-colors hover:bg-[var(--ka-cta-hover)] disabled:opacity-50"
					>
						{recoveryBusy ? 'Sending...' : 'Send Reset Link'}
					</button>
					<button
						type="button"
						onclick={() => {
							mode = 'login';
							recoveryError = null;
							recoveryNotice = null;
						}}
						class="w-full cursor-pointer text-center text-xs font-medium text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
					>
						← Back to Sign In
					</button>
				</form>
			{:else}
				<form class="mt-4 space-y-3" onsubmit={handleSubmit}>
					<div>
						<label for="auth-handle" class="block text-xs font-semibold text-[var(--ka-ink)]">
							Player Handle
						</label>
						<input
							id="auth-handle"
							type="text"
							bind:value={handle}
							placeholder="e.g. apex_driver"
							autocomplete="username"
							required
							minlength={3}
							maxlength={20}
							class="mt-1 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-canvas)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
						/>
					</div>

					{#if mode === 'register'}
						<div>
							<label for="auth-email" class="block text-xs font-semibold text-[var(--ka-ink)]">
								Email <span class="font-normal text-[var(--ka-ink-muted)]">
									(optional, for recovery)
								</span>
							</label>
							<input
								id="auth-email"
								type="email"
								bind:value={email}
								placeholder="you@example.com"
								autocomplete="email"
								class="mt-1 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-canvas)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
							/>
						</div>
					{/if}

					<div>
						<div class="flex items-center justify-between">
							<label for="auth-password" class="block text-xs font-semibold text-[var(--ka-ink)]">
								Password
							</label>
							{#if mode === 'login'}
								<button
									type="button"
									data-testid="forgot-password-link"
									onclick={() => {
										mode = 'forgot';
										authState.error = null;
									}}
									class="cursor-pointer text-[11px] font-medium text-[var(--ka-ink-secondary)] hover:text-[var(--ka-ink)]"
								>
									Forgot password?
								</button>
							{/if}
						</div>
						<input
							id="auth-password"
							type="password"
							bind:value={password}
							placeholder="Minimum 8 characters"
							autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
							required
							minlength={8}
							class="mt-1 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-canvas)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
						/>
					</div>

					{#if mode === 'register'}
						<div class="rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] p-3">
							<label class="flex cursor-pointer items-start gap-2.5 text-xs leading-snug">
								<input
									id="auth-consent-checkbox"
									data-testid="auth-consent-checkbox"
									type="checkbox"
									bind:checked={ageAndTermsConfirmed}
									required
									class="mt-0.5 h-4 w-4 shrink-0 accent-[#141413]"
								/>
								<span class="text-[var(--ka-ink-secondary)]">
									I confirm I am <strong class="text-[var(--ka-ink)]">at least 13 years old</strong>
									and agree to the
									<a
										href={resolve('/terms')}
										onclick={onClose}
										class="font-semibold text-[var(--ka-ink)] underline"
									>
										Terms &amp; Conditions
									</a>
									and
									<a
										href={resolve('/privacy')}
										onclick={onClose}
										class="font-semibold text-[var(--ka-ink)] underline"
									>
										Privacy Policy
									</a>.
								</span>
							</label>
							<div class="mt-2 pl-6">
								<button
									type="button"
									data-testid="under-13-guest-btn"
									onclick={activateUnder13Guest}
									class="cursor-pointer text-[11px] font-medium text-[var(--ka-ink-muted)] underline underline-offset-2 hover:text-[var(--ka-ink)]"
								>
									Under 13? Play locally as Guest instead →
								</button>
							</div>
						</div>
					{/if}

					<button
						type="submit"
						data-testid="auth-submit-btn"
						disabled={authState.loading}
						class="w-full rounded-lg bg-[var(--ka-cta-bg)] px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase transition-colors hover:bg-[var(--ka-cta-hover)] disabled:opacity-50"
					>
						{authState.loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
					</button>
				</form>

				<div class="my-4 flex items-center gap-3 text-[11px] text-[var(--ka-ink-muted)]">
					<span class="h-px flex-1 bg-[var(--ka-border)]"></span>
					<span class="uppercase">or</span>
					<span class="h-px flex-1 bg-[var(--ka-border)]"></span>
				</div>

				<button
					type="button"
					data-testid="google-login-btn"
					onclick={handleGoogleClick}
					class="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)] hover:bg-[var(--ka-subtle)]"
				>
					<svg viewBox="0 0 24 24" class="h-4 w-4" aria-hidden="true">
						<path
							fill="#4285F4"
							d="M23.7 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.6c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.7z"
						/>
						<path
							fill="#34A853"
							d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.9-5H1.1v3.1C3.1 21.3 7.2 24 12 24z"
						/>
						<path
							fill="#FBBC05"
							d="M5.1 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.1C.4 8.2 0 10 0 12s.4 3.8 1.1 5.4l4-3.1z"
						/>
						<path
							fill="#EA4335"
							d="M12 4.7c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.2 0 3.1 2.7 1.1 6.6l4 3.1c1-2.9 3.7-5 6.9-5z"
						/>
					</svg>
					<span>Continue with Google</span>
				</button>
			{/if}

			{#if launchGateMode && onPlayAsGuest}
				<div class="mt-4 border-t border-[var(--ka-border)] pt-4">
					<button
						type="button"
						data-testid="guest-continue-btn"
						onclick={onPlayAsGuest}
						class="w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-ink)] uppercase transition-colors hover:border-[var(--ka-border-strong)]"
					>
						Play Directly as Guest
					</button>
					<p class="mt-1.5 text-center text-[11px] text-[var(--ka-ink-muted)]">
						Guest progress and scores erase automatically when this tab closes.
					</p>
				</div>
			{/if}

			<p
				class="mt-4 border-t border-[var(--ka-border)] pt-3 text-center text-[11px] text-[var(--ka-ink-muted)]"
			>
				<a href={resolve('/privacy')} onclick={onClose} class="hover:text-[var(--ka-ink)]">
					Privacy
				</a>
				<span class="mx-1.5">·</span>
				<a href={resolve('/terms')} onclick={onClose} class="hover:text-[var(--ka-ink)]">Terms</a>
				<span class="mx-1.5">·</span>
				<a href={resolve('/support')} onclick={onClose} class="hover:text-[var(--ka-ink)]">
					Support
				</a>
			</p>
		</div>
	</div>
{/if}
