<script lang="ts">
	import { resolve } from '$app/paths';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';
</script>

<svelte:head>
	<title>Terms &amp; Conditions — Side Quest</title>
	<meta
		name="description"
		content="Terms of play, leaderboard integrity, and account guidelines on Side Quest."
	/>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-[var(--ka-canvas)] text-[var(--ka-ink)]">
	<PortalHeader currentPath="/terms" />

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-8 sm:py-14">
		<p class="text-xs font-semibold tracking-[0.16em] text-[var(--ka-ink-muted)] uppercase">
			Legal &amp; Fair Play
		</p>
		<h1 class="mt-2 text-3xl font-bold tracking-tight">Terms &amp; Conditions</h1>
		<p class="mt-2 text-sm text-[var(--ka-ink-secondary)]">Last updated: December 9, 2026</p>

		<div class="mt-8 divide-y divide-[var(--ka-border)] border-t border-[var(--ka-border)]">
			<section class="py-6">
				<h2 class="text-base font-bold">1. Accounts &amp; Player Handles</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Choose a respectful handle (3–20 alphanumeric or underscore characters). We reserve the
					right to rename or remove accounts that use offensive handles, impersonate other players,
					or attempt unauthorized access.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">2. Fair Play &amp; Leaderboard Integrity</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Public leaderboards require server-signed session tokens and automated plausibility
					checks. Automated bots, tampered payloads, speed hacks, or exploit abuse may result in
					score removal or leaderboard suspension.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">3. Guest Play &amp; Data Loss</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Guest play is intentionally temporary and clears when your browser session closes. Sign in
					with a handle or Google account if you want persistent saves across restarts and devices.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">4. Service Availability</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Side Quest games and services are provided as-is without warranty of uninterrupted uptime.
					Game mechanics, par times, and scoring seasons may be rebalanced as new titles join the
					hub.
				</p>
			</section>

			<section class="py-6">
				<h2 class="text-base font-bold">5. Questions</h2>
				<p class="mt-2 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
					Reach out anytime on the
					<a
						href={resolve('/support')}
						class="font-semibold text-[var(--ka-ink)] underline underline-offset-4"
					>
						Help &amp; Support
					</a>
					page.
				</p>
			</section>
		</div>
	</main>
</div>
