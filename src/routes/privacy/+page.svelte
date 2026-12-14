<script lang="ts">
	import { resolve } from '$app/paths';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Privacy Policy — Side Quest</title>
	<meta
		name="description"
		content="How Side Quest handles guest sessions, encrypted accounts, browser storage, third-party processors, and data export/deletion."
	/>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-(--ka-canvas) text-(--ka-ink)">
	<PortalHeader currentPath="/privacy" />

	<main class="mx-auto w-full max-w-[1760px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
		<div class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
			<header class="lg:sticky lg:top-8 lg:col-span-4">
				<p class="text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase">
					Legal &amp; Privacy
				</p>
				<h1 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Privacy Policy</h1>
				<p class="mt-2 text-sm text-(--ka-ink-secondary)">
					Operated by <strong class="text-(--ka-ink)">{data.legal.operatorName}</strong>. Effective
					December 2026.
				</p>
			</header>

			<div
				class="divide-y divide-(--ka-border) rounded-xl border border-(--ka-border) bg-(--ka-surface) px-6 lg:col-span-8"
			>
				<section class="py-6" aria-labelledby="priv-guest">
					<h2 id="priv-guest" class="text-base font-bold">1. Ephemeral Guest Play</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						You can play Side Quest without creating an account or submitting personal information.
						Guest progression, unlocked circuits, and score summaries remain exclusively in your
						browser tab's temporary <code class="font-mono text-xs">sessionStorage</code> and erase automatically
						when you close the tab.
					</p>
				</section>

				<section class="py-6" aria-labelledby="priv-accounts">
					<h2 id="priv-accounts" class="text-base font-bold">
						2. Cloud Accounts &amp; Encrypted Records
					</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Creating an Arcade Handle (or signing in with Google) stores your public player handle,
						password hash (salted <code class="font-mono text-xs">scrypt</code>), saved game state,
						verified leaderboard scores, and consent timestamps in MongoDB Atlas. Optional email
						addresses and support reply emails are encrypted at rest with AES-256-GCM and indexed
						using HMAC blind indexes; we never display your email address publicly.
					</p>
				</section>

				<section class="py-6" aria-labelledby="priv-storage">
					<h2 id="priv-storage" class="text-base font-bold">
						3. Cookies, Local Storage &amp; Ghost Replays
					</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Side Quest uses zero advertising cookies or behavioral tracking pixels. Client storage
						is strictly functional:
					</p>
					<ul class="mt-3 list-disc space-y-1.5 pl-5 text-sm text-(--ka-ink-secondary)">
						<li>
							<strong class="text-(--ka-ink)">HTTP-only Session Cookie</strong> (<code
								class="font-mono text-xs"
							>
								sq_session
							</code>): Signed authentication cookie (<code class="font-mono text-xs">
								HttpOnly
							</code>,
							<code class="font-mono text-xs">SameSite=Lax</code>) used only when you sign in.
						</li>
						<li>
							<strong class="text-(--ka-ink)">sessionStorage</strong>: Temporary guest session state
							and active tab resume checkpoints.
						</li>
						<li>
							<strong class="text-(--ka-ink)">localStorage</strong>: UI Day/Night preference and
							durable score-submission outbox items scoped to your signed-in account (cleared
							cleanly when you sign out).
						</li>
						<li>
							<strong class="text-(--ka-ink)">IndexedDB</strong> (<code class="font-mono text-xs">
								sidequest_replays
							</code>): Local ghost lap/run replay recordings (&lt; 512 KB), isolated per signed-in
							account and purged on sign-out or account deletion.
						</li>
					</ul>
				</section>

				<section class="py-6" aria-labelledby="priv-processors">
					<h2 id="priv-processors" class="text-base font-bold">
						4. Service Providers &amp; Sub-Processors
					</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Only the minimum data required for core platform operation is processed by our
						infrastructure providers: Vercel (web hosting &amp; serverless execution), MongoDB Atlas
						(encrypted cloud database), Google OAuth (only if you choose Google Sign-In),
						transactional SMTP email delivery (only for verification, password resets, and support
						replies), and optional Cloudflare Turnstile bot protection on public authentication and
						support forms.
					</p>
				</section>

				<section class="py-6" aria-labelledby="priv-coppa">
					<h2 id="priv-coppa" class="text-base font-bold">5. Children's Privacy (COPPA 13+)</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Persistent cloud accounts, email collection, and leaderboard submissions require players
						to confirm they are at least 13 years old (or the minimum age of digital consent in
						their jurisdiction). Players under 13 should not create an account and may use ephemeral
						local Guest mode without sharing personal data.
					</p>
				</section>

				<section class="py-6" aria-labelledby="priv-rights">
					<h2 id="priv-rights" class="text-base font-bold">
						6. Data Portability, Erasure &amp; Contact
					</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Signed-in players can export a complete JSON archive of their account records or trigger
						immediate permanent cascading deletion (profile, sessions, tokens, cloud saves, scores,
						and linked support tickets) directly from
						<a href={resolve('/profile')} class="font-semibold text-(--ka-ink) underline">
							Player Profile → Data &amp; Privacy
						</a>.
					</p>
					<p class="mt-3 text-sm leading-relaxed text-(--ka-ink-secondary)">
						For privacy inquiries or offline deletion requests, reach out via
						<a href={resolve('/support')} class="font-semibold text-(--ka-ink) underline">
							Help &amp; Support
						</a>{#if data.legal.contactEmail}
							or email
							<a
								href={`mailto:${data.legal.contactEmail}`}
								class="font-semibold text-(--ka-ink) underline"
							>
								{data.legal.contactEmail}
							</a>{/if}.
					</p>
				</section>
			</div>
		</div>
	</main>
</div>
