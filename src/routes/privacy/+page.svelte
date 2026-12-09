<script lang="ts">
	import { resolve } from '$app/paths';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';
</script>

<svelte:head>
	<title>Privacy Policy — Side Quest</title>
	<meta
		name="description"
		content="How Side Quest handles guest sessions, cloud saves, and player privacy."
	/>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader currentPath="/privacy" />

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-8 sm:py-14">
		<p class="text-xs font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
			Legal &amp; Privacy
		</p>
		<h1 class="mt-2 text-3xl font-bold tracking-tight">Privacy Policy</h1>
		<p class="mt-2 text-sm text-[var(--ka-ink-secondary)]">Last updated: December 9, 2026</p>

		<div class="mt-8 divide-y divide-[var(--ka-border)] border-t border-[var(--ka-border)]">
			<section class="py-6">
				<h2 class="text-base font-bold">1. Guest Sessions vs. Signed-In Accounts</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					When you play as a Guest, active progress is held strictly inside your browser tab’s
					<code class="font-mono text-xs text-[var(--ka-ink)]">sessionStorage</code> and is cleared automatically
					when the session closes. Guest runs are not uploaded to public leaderboards.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">2. Account Information &amp; Encryption</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					When you register an arcade handle, sign in with Google, or save a recovery email, your
					passwords are stored using per-user salted <code
						class="font-mono text-xs text-[var(--ka-ink)]"
					>
						scrypt
					</code>
					hashes and linked email addresses are encrypted at rest with
					<code class="font-mono text-xs text-[var(--ka-ink)]">AES-256-GCM</code>. Only your public
					player handle, chosen emblem, and validated leaderboard records appear on public
					standings.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">3. Local Preferences &amp; Ghost Replays</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Display theme, volume/mute settings, and screen shake preferences stay in local browser
					storage and optionally sync to your profile when signed in. Personal best time-trial
					ghosts are stored locally in browser IndexedDB under your active account scope.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">4. Cookies, Trackers &amp; Emails</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Side Quest uses strictly essential HTTP-only session cookies for authentication and OAuth
					PKCE checks. We do not use third-party advertising cookies or behavioral tracking scripts.
					Transactional emails are sent solely for verification, password resets, or replies to your
					own support requests.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">5. Data Deletion &amp; Requests</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					To export your records or request full account deletion, submit a request through the
					<a
						href={resolve('/support')}
						class="font-semibold text-[var(--ka-ink)] underline underline-offset-4"
					>
						Help &amp; Support
					</a>
					page from your verified email or signed-in session.
				</p>
			</section>
		</div>
	</main>
</div>
