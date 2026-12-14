<script lang="ts">
	import { resolve } from '$app/paths';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Terms &amp; Conditions — Side Quest</title>
	<meta
		name="description"
		content="Side Quest account eligibility, fair play rules, leaderboard integrity, and governing terms."
	/>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-(--ka-canvas) text-(--ka-ink)">
	<PortalHeader currentPath="/terms" />

	<main class="mx-auto w-full max-w-[1760px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
		<div class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
			<header class="lg:sticky lg:top-8 lg:col-span-4">
				<p class="text-[11px] font-semibold tracking-[0.16em] text-(--ka-ink-muted) uppercase">
					Legal &amp; Terms
				</p>
				<h1 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Terms &amp; Conditions</h1>
				<p class="mt-2 text-sm text-(--ka-ink-secondary)">
					Operated by <strong class="text-(--ka-ink)">{data.legal.operatorName}</strong>. By
					creating an account or playing Side Quest, you agree to these terms.
				</p>
			</header>

			<div
				class="divide-y divide-(--ka-border) rounded-xl border border-(--ka-border) bg-(--ka-surface) px-6 lg:col-span-8"
			>
				<section class="py-6" aria-labelledby="terms-eligibility">
					<h2 id="terms-eligibility" class="text-base font-bold">1. Account Eligibility (13+)</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						You must be at least 13 years old (or the minimum legal age in your country) to register
						a Side Quest account or connect Google OAuth. Players under 13 may only use ephemeral
						Guest play in the current browser tab with no persistent cloud profile.
					</p>
				</section>

				<section class="py-6" aria-labelledby="terms-accounts">
					<h2 id="terms-accounts" class="text-base font-bold">2. Player Handles &amp; Conduct</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Choose an appropriate handle that does not impersonate others or contain offensive
						language. Keep your password confidential. Accounts are personal and may not be sold,
						shared, or automated without permission. You may export or permanently delete your
						account at any time in <a href={resolve('/profile')} class="font-semibold underline">
							Profile
						</a>.
					</p>
				</section>

				<section class="py-6" aria-labelledby="terms-fairplay">
					<h2 id="terms-fairplay" class="text-base font-bold">
						3. Fair Play &amp; Leaderboard Integrity
					</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						All cloud runs are protected by cryptographic run tokens and server-side plausibility
						validation. Tampering with game timing, replaying forged submissions, running automated
						bots, or attempting to exploit platform APIs will result in score rejection or permanent
						account suspension.
					</p>
				</section>

				<section class="py-6" aria-labelledby="terms-service">
					<h2 id="terms-service" class="text-base font-bold">
						4. Service Availability &amp; Disclaimer
					</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						Side Quest and individual arcade titles are provided "as is" without warranties of
						uninterrupted availability. Games may be temporarily placed under maintenance or retired
						to protect leaderboard fairness or platform stability.
					</p>
				</section>

				<section class="py-6" aria-labelledby="terms-law">
					<h2 id="terms-law" class="text-base font-bold">5. Governing Law &amp; Contact</h2>
					<p class="mt-2 text-sm leading-relaxed text-(--ka-ink-secondary)">
						These terms are governed by the laws of <strong class="text-(--ka-ink)">
							{data.legal.governingLaw}
						</strong>, without regard to conflict-of-law principles. For questions or legal notices,
						please review our
						<a href={resolve('/privacy')} class="font-semibold text-(--ka-ink) underline">
							Privacy Policy
						</a>
						or contact us through
						<a href={resolve('/support')} class="font-semibold text-(--ka-ink) underline">
							Help &amp; Support
						</a>{#if data.legal.contactEmail}
							at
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
