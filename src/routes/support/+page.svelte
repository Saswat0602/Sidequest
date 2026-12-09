<script lang="ts">
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import { SUPPORT_CATEGORIES, type SupportCategory } from '#lib/platform/profile/types.js';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';

	const FAQS: readonly { readonly q: string; readonly a: string }[] = [
		{
			q: 'Why did my Guest progress disappear after closing the tab?',
			a: 'Guest runs are stored in ephemeral tab sessionStorage by design so shared devices stay private. Sign in from the top bar to save progress and leaderboard records to your account.'
		},
		{
			q: 'What controls are supported across Side Quest?',
			a: 'Most games support keyboard (WASD / Arrows / Space), touch controls on mobile, and standard Gamepads where applicable. Click "Controls ?" in the top bar inside any game to view bindings and toggle Screen Shake.'
		},
		{
			q: 'How do I recover a forgotten password?',
			a: 'Open Sign In, select "Forgot password?", and enter your handle or linked email address. Ensure you added an email address on your Profile page first.'
		},
		{
			q: 'Game audio is silent or 3D performance feels sluggish — what helps?',
			a: 'Click inside the game canvas once to unlock Web Audio, check the top bar Audio (M) button, and turn off Screen Shake inside Controls (?) or Profile if you prefer minimal motion. Ensure hardware acceleration is enabled in your browser for 3D WebGL.'
		}
	];

	let category = $state<SupportCategory>('Bug Report');
	let replyEmail = $state('');
	let subject = $state('');
	let message = $state('');
	let submitting = $state(false);
	let errorText = $state<string | null>(null);
	let submittedTicket = $state<{ id: string; mailSent: boolean } | null>(null);

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		errorText = null;
		submittedTicket = null;
		submitting = true;
		try {
			const res = await fetch('/api/support', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ category, replyEmail, subject, message })
			});
			const data = (await res.json()) as {
				error?: string;
				ticketId?: string;
				mailSent?: boolean;
			};
			if (!res.ok) {
				errorText = data.error ?? 'Unable to send support message.';
				return;
			}
			submittedTicket = {
				id: data.ticketId ?? 'queued',
				mailSent: Boolean(data.mailSent)
			};
			subject = '';
			message = '';
		} catch {
			errorText = 'Network error while reaching support.';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Help &amp; Support — Side Quest</title>
	<meta
		name="description"
		content="Quick answers and player support for Side Quest games and accounts."
	/>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader currentPath="/support" />

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-8 sm:py-14">
		<p class="text-xs font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
			Player Assistance
		</p>
		<h1 class="mt-2 text-3xl font-bold tracking-tight">Help &amp; Support</h1>
		<p class="mt-2 text-sm text-[var(--ka-ink-secondary)]">
			Common answers below, or send a direct message to our support inbox.
		</p>

		<!-- Open Clean FAQ List -->
		<section
			class="mt-8 border-t border-[var(--ka-border)]"
			aria-label="Frequently Asked Questions"
		>
			{#each FAQS as item (item.q)}
				<details class="group border-b border-[var(--ka-border)] py-4">
					<summary
						class="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[var(--ka-ink)]"
					>
						<span>{item.q}</span>
						<span class="font-mono text-xs text-[var(--ka-ink-muted)] group-open:hidden">+</span>
						<span class="hidden font-mono text-xs text-[var(--ka-ink-muted)] group-open:inline">
							−
						</span>
					</summary>
					<p class="mt-2.5 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">{item.a}</p>
				</details>
			{/each}
		</section>

		<!-- Flat Direct Support Form -->
		<section class="mt-12" aria-labelledby="support-form-heading">
			<h2 id="support-form-heading" class="text-xl font-bold">Contact Support</h2>
			<p class="mt-1 text-sm text-[var(--ka-ink-secondary)]">
				{#if authState.user}
					Signed in as <strong class="text-[var(--ka-ink)]">{authState.user.handle}</strong>. We
					will send a copy to your reply email.
				{:else}
					Share details below and we will follow up by email.
				{/if}
			</p>

			{#if errorText}
				<p
					role="alert"
					class="mt-4 border-l-2 border-[#b92b27] pl-3 text-xs font-medium text-[var(--ka-warn-ink)]"
				>
					{errorText}
				</p>
			{/if}

			{#if submittedTicket}
				<div
					data-testid="support-success"
					class="mt-4 border-l-2 border-[var(--ka-sage-border)] pl-3 text-sm text-[var(--ka-sage-ink)]"
				>
					Request recorded (ref <strong>#{submittedTicket.id.slice(0, 8)}</strong>).
					{submittedTicket.mailSent
						? ' Confirmation sent to your email.'
						: ' Saved cleanly for review.'}
				</div>
			{/if}

			<form class="mt-6 space-y-5" onsubmit={handleSubmit}>
				<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
					<div>
						<label for="support-category" class="block text-xs font-semibold text-[var(--ka-ink)]">
							Topic
						</label>
						<select
							id="support-category"
							bind:value={category}
							class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
						>
							{#each SUPPORT_CATEGORIES as cat (cat)}
								<option value={cat}>{cat}</option>
							{/each}
						</select>
					</div>

					<div>
						<label for="support-email" class="block text-xs font-semibold text-[var(--ka-ink)]">
							Reply Email
						</label>
						<input
							id="support-email"
							type="email"
							required
							bind:value={replyEmail}
							placeholder="you@example.com"
							class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
						/>
					</div>
				</div>

				<div>
					<label for="support-subject" class="block text-xs font-semibold text-[var(--ka-ink)]">
						Subject
					</label>
					<input
						id="support-subject"
						type="text"
						required
						minlength={3}
						maxlength={120}
						bind:value={subject}
						placeholder="Brief summary of the issue"
						class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
					/>
				</div>

				<div>
					<label for="support-message" class="block text-xs font-semibold text-[var(--ka-ink)]">
						Details
					</label>
					<textarea
						id="support-message"
						rows={5}
						required
						minlength={10}
						maxlength={2000}
						bind:value={message}
						placeholder="Share which game, browser/device, and what happened..."
						class="mt-1.5 w-full rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-2 text-sm text-[var(--ka-ink)] focus:border-[var(--ka-border-strong)] focus:outline-none"
					></textarea>
				</div>

				<button
					type="submit"
					data-testid="support-submit-btn"
					disabled={submitting}
					class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg bg-[var(--ka-cta-bg)] px-5 py-2 text-xs font-semibold tracking-wider text-[var(--ka-cta-ink)] uppercase transition-colors hover:bg-[var(--ka-cta-hover)] disabled:opacity-50"
				>
					{submitting ? 'Sending...' : 'Send Message'}
				</button>
			</form>
		</section>
	</main>
</div>
