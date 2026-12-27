<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import LeaderboardSection from '#lib/platform/ui/LeaderboardSection.svelte';
	import PortalHeader from '#lib/platform/ui/PortalHeader.svelte';

	const canonicalUrl = $derived(`${page.url.origin}/leaderboards`);
	const ogImageUrl = $derived(`${page.url.origin}/og/hub.png`);
</script>

<svelte:head>
	<title>Leaderboards — Side Quest</title>
	<meta
		name="description"
		content="Global arcade rankings and per-game leaderboards across Side Quest. Compare All-Time, Weekly, and Daily high scores."
	/>
	<link rel="canonical" href={canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={canonicalUrl} />
	<meta property="og:title" content="Leaderboards — Side Quest" />
	<meta
		property="og:description"
		content="Global arcade rankings and per-game leaderboards across Side Quest."
	/>
	<meta property="og:image" content={ogImageUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Leaderboards — Side Quest" />
	<meta name="twitter:image" content={ogImageUrl} />
</svelte:head>

<div
	class="flex min-h-dvh w-full flex-col overflow-x-hidden bg-(--ka-canvas) pb-20 text-(--ka-ink) antialiased transition-colors duration-200 md:pb-0"
>
	<PortalHeader currentPath="/leaderboards" />

	<main class="mx-auto w-full max-w-[1760px] flex-1 px-4 pt-6 pb-10 sm:px-6 lg:px-8">
		<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
			<div>
				<p
					class="font-mono text-[10px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase"
				>
					Hall of Fame
				</p>
				<h1 class="mt-1 text-2xl font-bold tracking-tight text-(--ka-ink) sm:text-3xl">
					Leaderboards
				</h1>
				<p class="mt-1.5 text-sm text-(--ka-ink-secondary)">
					Verified global arcade rankings and per-game boards across all playable titles.
				</p>
			</div>

			<a
				href={resolve('/')}
				class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-surface) px-3.5 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
			>
				<svg viewBox="0 0 16 16" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
					<path
						d="M10 3.5 5.5 8l4.5 4.5"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span>Back to Games</span>
			</a>
		</div>

		<LeaderboardSection autoActivate={true} showHeaderHeading={false} />
	</main>

	<footer class="border-t border-(--ka-border) bg-(--ka-canvas)">
		<div
			class="mx-auto flex w-full max-w-[1760px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-(--ka-ink-muted) sm:px-6 lg:px-8"
		>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span class="font-semibold text-(--ka-ink)">Side Quest</span>
				<span>· Necessary session cookie for accounts; local storage for guest play.</span>
			</div>
			<nav class="flex flex-wrap items-center gap-4" aria-label="Footer Navigation">
				{#if authState.user}
					<a href={resolve('/profile')} class="hover:text-(--ka-ink)">Profile</a>
				{/if}
				<a href={resolve('/support')} class="hover:text-(--ka-ink)">Help &amp; Support</a>
				<a href={resolve('/privacy')} class="hover:text-(--ka-ink)">Privacy</a>
				<a href={resolve('/terms')} class="hover:text-(--ka-ink)">Terms</a>
			</nav>
		</div>
	</footer>

	<!-- Mobile Bottom Navigation Dock -->
	<nav
		aria-label="Mobile Navigation"
		class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-3 border-t border-(--ka-border) bg-(--ka-hud-panel) backdrop-blur-sm md:hidden"
	>
		<a
			href={resolve('/')}
			class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)"
		>
			<svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" aria-hidden="true">
				<rect x="3" y="3" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.5" />
				<rect x="11" y="3" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.5" />
				<rect x="3" y="11" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.5" />
				<rect
					x="11"
					y="11"
					width="6"
					height="6"
					rx="1.2"
					stroke="currentColor"
					stroke-width="1.5"
				/>
			</svg>
			<span>Games</span>
		</a>
		<a
			href={resolve('/leaderboards')}
			aria-current="page"
			class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink)"
		>
			<svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" aria-hidden="true">
				<path
					d="M6 16V8h3v8m2 0V4h3v12M3 16v-5h3"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
			<span>Ranks</span>
		</a>
		<a
			href={resolve(authState.user ? '/profile' : '/support')}
			class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)"
		>
			<svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" aria-hidden="true">
				<circle cx="10" cy="7" r="3" stroke="currentColor" stroke-width="1.5" />
				<path
					d="M4 16.5c.8-2.8 3.2-4.2 6-4.2s5.2 1.4 6 4.2"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</svg>
			<span>{authState.user ? 'Profile' : 'Support'}</span>
		</a>
	</nav>
</div>
