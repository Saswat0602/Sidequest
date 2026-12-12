<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import {
		GAME_CATALOG,
		type GameCategory,
		type GameManifest
	} from '#lib/platform/game-catalog.js';
	import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
	import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import AuthModal from '#lib/platform/ui/AuthModal.svelte';
	import AvatarEmblem from '#lib/platform/ui/AvatarEmblem.svelte';
	import GameCard from '#lib/platform/ui/GameCard.svelte';
	import LeaderboardSection from '#lib/platform/ui/LeaderboardSection.svelte';
	import SignOutModal from '#lib/platform/ui/SignOutModal.svelte';

	let kerbStatsSummary = $state<string | null>(null);
	let localMetrics = $state<Readonly<Record<string, UnifiedGameMetrics>>>({});
	let selectedCategory = $state<'All' | GameCategory>('All');
	let pendingGame = $state<GameManifest | null>(null);
	let signOutConfirmOpen = $state(false);
	let boardRefreshNonce = $state(0);

	const availableCategories = $derived.by((): readonly ('All' | GameCategory)[] => {
		const cats: ('All' | GameCategory)[] = ['All'];
		for (const game of GAME_CATALOG) {
			for (const c of game.categories) {
				if (!cats.includes(c)) cats.push(c);
			}
		}
		return cats;
	});

	const filteredGames = $derived.by(() => {
		const category = selectedCategory;
		if (category === 'All') return GAME_CATALOG;
		return GAME_CATALOG.filter((game) => game.categories.includes(category));
	});

	let metricsRequestId = 0;

	function refreshLocalStatsSummary(): void {
		const requestId = ++metricsRequestId;
		const ownerId = authState.user?.id ?? null;
		const cloudSummary = authState.summaries['kerb-racing']?.resumeSummary;
		kerbStatsSummary = authState.user && cloudSummary ? cloudSummary : null;

		void Promise.all(
			GAME_CATALOG.map(async (game) => {
				const entry = getClientGameRuntime(game.slug);
				const metrics = entry?.loadMetrics ? await entry.loadMetrics(ownerId) : null;
				return [game.slug, metrics] as const;
			})
		).then((pairs) => {
			if (requestId !== metricsRequestId) return;
			const next: Record<string, UnifiedGameMetrics> = {};
			for (const [slug, metrics] of pairs) {
				if (metrics) next[slug] = metrics;
			}
			localMetrics = next;
		});
	}

	function handleLaunchGame(game: GameManifest, event?: MouseEvent): void {
		if (authState.canLaunchDirectly()) {
			return;
		}
		event?.preventDefault();
		pendingGame = game;
		authState.openSignInModal(game.route, true);
	}

	async function handleConfirmSignOut(): Promise<void> {
		await authState.logout();
		signOutConfirmOpen = false;
		refreshLocalStatsSummary();
		boardRefreshNonce += 1;
	}

	onMount(() => {
		refreshLocalStatsSummary();
		void authState.refresh().then(async () => {
			if (authState.user && authState.online) {
				await authState.syncLocalKerbCareer();
				boardRefreshNonce += 1;
			}
			refreshLocalStatsSummary();
		});
	});

	function scrollToSection(id: string): void {
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
	}
</script>

<div
	data-testid="game-hub"
	class="flex min-h-dvh w-full flex-col overflow-x-hidden bg-[var(--ka-canvas)] text-[var(--ka-ink)] antialiased transition-colors duration-200"
>
	<!-- Top Navigation Bar -->
	<header class="border-b border-[var(--ka-border)] bg-[var(--ka-canvas)]">
		<div
			class="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-10"
		>
			<div class="flex items-center gap-2.5">
				<span
					class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#141413] text-white"
					aria-hidden="true"
				>
					<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none">
						<path d="M4 18 L11 6 L15 6 L8 18 Z" fill="#f5f5f2" />
						<path d="M12 18 L16.5 10.5 L20 10.5 L15.5 18 Z" fill="#b92b27" />
					</svg>
				</span>
				<span class="text-sm font-bold tracking-[0.14em] text-[var(--ka-ink)] uppercase">
					Side Quest
				</span>
			</div>

			<nav class="flex items-center gap-2 sm:gap-3" aria-label="Primary Navigation">
				<button
					type="button"
					onclick={() => scrollToSection('leaderboards')}
					class="hidden cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ka-ink-secondary)] transition-colors hover:text-[var(--ka-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:outline-none sm:inline-flex"
				>
					Leaderboards
				</button>

				{#if authState.user}
					<a
						href={resolve('/profile')}
						data-testid="profile-link"
						class="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
						title="Player profile & preferences"
					>
						<AvatarEmblem
							emblem={authState.user.avatarEmblem}
							accent={authState.user.accentPreset}
							size="sm"
						/>
						<span class="hidden sm:inline">Profile</span>
					</a>
					<button
						type="button"
						data-testid="auth-button"
						onclick={() => {
							signOutConfirmOpen = true;
						}}
						class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
						title="Sign out"
					>
						<span>{authState.user.handle}</span>
						<span class="text-[var(--ka-ink-muted)]">· Sign Out</span>
					</button>
				{:else}
					<button
						type="button"
						data-testid="auth-button"
						onclick={() => {
							pendingGame = null;
							authState.openSignInModal(null, false);
						}}
						class="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
					>
						Sign In
					</button>
				{/if}

				<button
					type="button"
					data-testid="theme-toggle"
					aria-label={themeState.mode === 'night' ? 'Switch to Day mode' : 'Switch to Night mode'}
					aria-pressed={themeState.mode === 'night'}
					onclick={toggleThemeMode}
					class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:outline-none"
				>
					{#if themeState.mode === 'night'}
						<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
							<path
								d="M10 3.2a.8.8 0 0 1 .8.8v1.2a.8.8 0 1 1-1.6 0V4a.8.8 0 0 1 .8-.8Zm0 10.8a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6.8-4.8a.8.8 0 0 1 0 1.6h-1.2a.8.8 0 1 1 0-1.6h1.2Zm-12.4 0a.8.8 0 0 1 0 1.6H3.2a.8.8 0 1 1 0-1.6h1.2ZM10 14a.8.8 0 0 1 .8.8V16a.8.8 0 1 1-1.6 0v-1.2A.8.8 0 0 1 10 14Zm4.8-7.7a.8.8 0 0 1 0 1.1l-.85.85a.8.8 0 1 1-1.13-1.13l.85-.85a.8.8 0 0 1 1.13 0Zm-7.62 7.62a.8.8 0 0 1 0 1.13l-.85.85a.8.8 0 0 1-1.13-1.13l.85-.85a.8.8 0 0 1 1.13 0Zm8.47 1.98a.8.8 0 0 1-1.13 0l-.85-.85a.8.8 0 0 1 1.13-1.13l.85.85a.8.8 0 0 1 0 1.13ZM7.2 7.45a.8.8 0 0 1-1.13 0l-.85-.85a.8.8 0 0 1 1.13-1.13l.85.85a.8.8 0 0 1 0 1.13Z"
							/>
						</svg>
						<span>Day</span>
					{:else}
						<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
							<path
								d="M15.9 12.6a6.4 6.4 0 0 1-8.5-8.5.75.75 0 0 0-.96-.96 7.5 7.5 0 1 0 10.42 10.42.75.75 0 0 0-.96-.96Z"
							/>
						</svg>
						<span>Night</span>
					{/if}
				</button>
			</nav>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 lg:px-10">
		<!-- Game Selection Library -->
		<section id="games" class="py-6 sm:py-8" aria-label="Available Games">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h1 class="text-2xl font-bold tracking-tight text-[var(--ka-ink)] sm:text-3xl">Games</h1>
				<div
					class="flex flex-wrap items-center gap-1.5"
					role="group"
					aria-label="Filter games by category"
				>
					{#each availableCategories as category (category)}
						<button
							type="button"
							data-testid={`filter-cat-${category.toLowerCase()}`}
							aria-pressed={selectedCategory === category}
							onclick={() => (selectedCategory = category)}
							class={`min-h-8 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
								selectedCategory === category
									? 'border-[var(--ka-ink)] bg-[var(--ka-ink)] text-[var(--ka-canvas)]'
									: 'border-[var(--ka-border)] bg-[var(--ka-surface)] text-[var(--ka-ink-secondary)] hover:border-[var(--ka-border-strong)] hover:text-[var(--ka-ink)]'
							}`}
						>
							{category}
						</button>
					{/each}
				</div>
			</div>

			<div class="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
				{#each filteredGames as game (game.id)}
					{@const cloudSummary = authState.summaries[game.slug]?.resumeSummary}
					{@const cloudMetrics = authState.summaries[game.slug]?.metrics}
					<GameCard
						{game}
						metrics={cloudMetrics ?? localMetrics[game.slug] ?? null}
						statsSummary={game.id === 'kerb-racing' ? kerbStatsSummary : (cloudSummary ?? null)}
						onLaunch={handleLaunchGame}
					/>
				{/each}
			</div>
		</section>

		<!-- Platform & Per-Game Leaderboards -->
		<LeaderboardSection refreshNonce={boardRefreshNonce} />
	</main>

	<footer class="border-t border-[var(--ka-border)] bg-[var(--ka-canvas)]">
		<div
			class="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[var(--ka-ink-muted)] sm:px-6 lg:px-10"
		>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span class="font-semibold text-[var(--ka-ink)]">Side Quest</span>
				<span>· Necessary session cookie for accounts; local storage for guest play.</span>
			</div>
			<nav class="flex flex-wrap items-center gap-4" aria-label="Footer Navigation">
				{#if authState.user}
					<a href={resolve('/profile')} class="hover:text-[var(--ka-ink)]">Profile</a>
				{/if}
				<a href={resolve('/support')} class="hover:text-[var(--ka-ink)]">Help &amp; Support</a>
				<a href={resolve('/privacy')} class="hover:text-[var(--ka-ink)]">Privacy</a>
				<a href={resolve('/terms')} class="hover:text-[var(--ka-ink)]">Terms</a>
			</nav>
		</div>
	</footer>

	<AuthModal
		open={authState.authModalOpen}
		launchGateMode={authState.launchGateMode}
		nextRoute={pendingGame?.route ?? '/'}
		onClose={() => {
			pendingGame = null;
			authState.closeAuthModal();
		}}
		onAuthenticated={() => {
			const target = pendingGame;
			pendingGame = null;
			authState.closeAuthModal();
			refreshLocalStatsSummary();
			boardRefreshNonce += 1;
			if (target) {
				void goto(resolve('/games/[slug]', { slug: target.slug }));
			}
		}}
		onPlayAsGuest={() => {
			const target = pendingGame;
			pendingGame = null;
			authState.activateGuestSession();
			refreshLocalStatsSummary();
			if (target) {
				void goto(resolve('/games/[slug]', { slug: target.slug }));
			}
		}}
	/>

	<SignOutModal
		open={signOutConfirmOpen && authState.user !== null}
		handle={authState.user?.handle ?? ''}
		loading={authState.loading}
		onCancel={() => {
			signOutConfirmOpen = false;
		}}
		onConfirm={() => {
			void handleConfirmSignOut();
		}}
	/>
</div>
