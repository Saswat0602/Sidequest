<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import {
		getPlayableCatalog,
		type GameCategory,
		type GameManifest
	} from '#lib/platform/game-catalog.js';
	import {
		aggregatePlayerStats,
		filterAndSortGames,
		resolveGameMetrics,
		type HubSortOption
	} from '#lib/platform/hub/hub-model.js';
	import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
	import { getClientGameRuntime } from '#lib/platform/registry/client-registry.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import AvatarEmblem from '#lib/platform/ui/AvatarEmblem.svelte';
	import GameCard from '#lib/platform/ui/GameCard.svelte';
	import HubSpotlight from '#lib/platform/ui/HubSpotlight.svelte';
	import LeaderboardSection from '#lib/platform/ui/LeaderboardSection.svelte';

	let localMetrics = $state<Readonly<Record<string, UnifiedGameMetrics>>>({});
	let selectedCategory = $state<'All' | GameCategory>('All');
	let searchQuery = $state('');
	let sortBy = $state<HubSortOption>('featured');
	let pendingGame = $state<GameManifest | null>(null);
	let signOutConfirmOpen = $state(false);
	let quickLaunchOpen = $state(false);
	let boardRefreshNonce = $state(0);

	const playableGames = getPlayableCatalog();

	const availableCategories = $derived.by((): readonly ('All' | GameCategory)[] => {
		const cats: ('All' | GameCategory)[] = ['All'];
		for (const game of playableGames) {
			for (const c of game.categories) {
				if (!cats.includes(c)) cats.push(c);
			}
		}
		return cats;
	});

	const filteredGames = $derived(
		filterAndSortGames(playableGames, {
			category: selectedCategory,
			query: searchQuery,
			sortBy,
			localMetrics,
			cloudSummaries: authState.summaries
		})
	);

	const playerStats = $derived(
		aggregatePlayerStats(playableGames, localMetrics, authState.summaries)
	);

	const hasActiveFilters = $derived(selectedCategory !== 'All' || searchQuery.trim().length > 0);

	let metricsRequestId = 0;

	function refreshLocalStatsSummary(): void {
		const requestId = ++metricsRequestId;
		const ownerId = authState.user?.id ?? null;

		void Promise.all(
			playableGames.map(async (game) => {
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

	function launchGameProgrammatically(game: GameManifest): void {
		quickLaunchOpen = false;
		if (authState.canLaunchDirectly()) {
			void goto(resolve('/games/[slug]', { slug: game.slug }));
			return;
		}
		pendingGame = game;
		authState.openSignInModal(game.route, true);
	}

	function handleSurpriseMe(): void {
		if (playableGames.length === 0) return;
		const pick = playableGames[Math.floor(Math.random() * playableGames.length)];
		if (pick) launchGameProgrammatically(pick);
	}

	async function handleConfirmSignOut(): Promise<boolean> {
		if (!(await authState.logout())) return false;
		signOutConfirmOpen = false;
		refreshLocalStatsSummary();
		boardRefreshNonce += 1;
		return true;
	}

	function scrollToSection(id: string): void {
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
	}

	function isTypingTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
	}

	function handleGlobalKeydown(event: KeyboardEvent): void {
		if (authState.authModalOpen || signOutConfirmOpen) return;
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			quickLaunchOpen = !quickLaunchOpen;
			return;
		}
		if (event.key === '/' && !isTypingTarget(event.target) && !quickLaunchOpen) {
			event.preventDefault();
			quickLaunchOpen = true;
		}
	}

	function resetLibraryFilters(): void {
		selectedCategory = 'All';
		searchQuery = '';
		sortBy = 'featured';
	}

	onMount(() => {
		refreshLocalStatsSummary();
		void authState.refresh().then(async () => {
			if (authState.user && authState.online) {
				const synced = await authState.syncGuestProgress();
				if (synced) boardRefreshNonce += 1;
			}
			refreshLocalStatsSummary();
		});
	});
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div
	data-testid="game-hub"
	class="flex min-h-dvh w-full flex-col overflow-x-hidden bg-(--ka-canvas) pb-20 text-(--ka-ink) antialiased transition-colors duration-200 md:pb-0"
>
	<!-- Sticky Matte Header -->
	<header
		class="sticky top-0 z-40 border-b border-(--ka-border) bg-(--ka-hud-panel) backdrop-blur-sm"
	>
		<div
			class="mx-auto flex h-15 w-full max-w-[1760px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
		>
			<!-- Brand -->
			<a
				href={resolve('/')}
				class="flex shrink-0 items-center gap-2.5 focus-visible:ring-2 focus-visible:ring-(--ka-border-strong) focus-visible:outline-none"
			>
				<span
					class="flex h-8 w-8 items-center justify-center rounded-lg border border-(--ka-border-strong) bg-[#141413] text-white"
					aria-hidden="true"
				>
					<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none">
						<path d="M4 18 L11 6 L15 6 L8 18 Z" fill="#f5f5f2" />
						<path d="M12 18 L16.5 10.5 L20 10.5 L15.5 18 Z" fill="#b92b27" />
					</svg>
				</span>
				<span class="text-sm font-bold tracking-[0.14em] text-(--ka-ink) uppercase">
					Side Quest
				</span>
			</a>

			<!-- Primary Desktop Navigation -->
			<nav
				class="hidden items-center gap-0.5 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-0.5 md:flex"
				aria-label="Primary Navigation"
			>
				<button
					type="button"
					onclick={() => scrollToSection('games')}
					class="cursor-pointer rounded-md px-3 py-1 text-xs font-semibold text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface) hover:text-(--ka-ink)"
				>
					Games
				</button>
				<button
					type="button"
					onclick={() => scrollToSection('daily-quest')}
					class="cursor-pointer rounded-md px-3 py-1 text-xs font-semibold text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface) hover:text-(--ka-ink)"
				>
					Daily Quest
				</button>
				<button
					type="button"
					onclick={() => scrollToSection('leaderboards')}
					class="cursor-pointer rounded-md px-3 py-1 text-xs font-semibold text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface) hover:text-(--ka-ink)"
				>
					Leaderboards
				</button>
			</nav>

			<!-- Utility Actions -->
			<div class="flex items-center gap-2">
				<button
					type="button"
					data-testid="quick-launch-trigger"
					onclick={() => (quickLaunchOpen = true)}
					aria-label="Quick launch games"
					class="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-(--ka-border) bg-(--ka-surface) px-2.5 text-xs text-(--ka-ink-secondary) transition-colors hover:border-(--ka-border-strong) hover:text-(--ka-ink)"
				>
					<svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
						<circle cx="9" cy="9" r="5.8" stroke="currentColor" stroke-width="1.6" />
						<path
							d="m13.5 13.5 3.2 3.2"
							stroke="currentColor"
							stroke-width="1.6"
							stroke-linecap="round"
						/>
					</svg>
					<span class="hidden lg:inline">Search</span>
					<kbd
						class="hidden rounded border border-(--ka-border) bg-(--ka-subtle) px-1.5 py-0.5 font-mono text-[10px] text-(--ka-ink-muted) sm:inline"
					>
						/
					</kbd>
				</button>

				{#if authState.user}
					<a
						href={resolve('/profile')}
						data-testid="profile-link"
						class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-surface) px-2.5 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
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
						onclick={(e) => {
							if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
							signOutConfirmOpen = true;
						}}
						class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-surface) px-3 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
						title="Sign out"
					>
						<span class="max-w-28 truncate">{authState.user.handle}</span>
						<span class="hidden text-(--ka-ink-muted) sm:inline">· Sign Out</span>
					</button>
				{:else}
					<button
						type="button"
						data-testid="auth-button"
						onclick={(e) => {
							if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
							pendingGame = null;
							authState.openSignInModal(null, false);
						}}
						class="inline-flex h-9 cursor-pointer items-center rounded-lg border border-(--ka-border) bg-(--ka-surface) px-3 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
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
					class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-(--ka-border) bg-(--ka-surface) px-2.5 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong) focus-visible:ring-2 focus-visible:ring-(--ka-border-strong) focus-visible:outline-none sm:px-3"
				>
					{#if themeState.mode === 'night'}
						<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
							<path
								d="M10 3.2a.8.8 0 0 1 .8.8v1.2a.8.8 0 1 1-1.6 0V4a.8.8 0 0 1 .8-.8Zm0 10.8a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6.8-4.8a.8.8 0 0 1 0 1.6h-1.2a.8.8 0 1 1 0-1.6h1.2Zm-12.4 0a.8.8 0 0 1 0 1.6H3.2a.8.8 0 1 1 0-1.6h1.2ZM10 14a.8.8 0 0 1 .8.8V16a.8.8 0 1 1-1.6 0v-1.2A.8.8 0 0 1 10 14Zm4.8-7.7a.8.8 0 0 1 0 1.1l-.85.85a.8.8 0 1 1-1.13-1.13l.85-.85a.8.8 0 0 1 1.13 0Zm-7.62 7.62a.8.8 0 0 1 0 1.13l-.85.85a.8.8 0 1 1-1.13-1.13l.85-.85a.8.8 0 0 1 1.13 0Zm8.47 1.98a.8.8 0 0 1-1.13 0l-.85-.85a.8.8 0 1 1 1.13-1.13l.85.85a.8.8 0 0 1 0 1.13ZM7.2 7.45a.8.8 0 0 1-1.13 0l-.85-.85a.8.8 0 1 1 1.13-1.13l.85.85a.8.8 0 0 1 0 1.13Z"
							/>
						</svg>
						<span class="hidden sm:inline">Day</span>
					{:else}
						<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-current" aria-hidden="true">
							<path
								d="M15.9 12.6a6.4 6.4 0 0 1-8.5-8.5.75.75 0 0 0-.96-.96 7.5 7.5 0 1 0 10.42 10.42.75.75 0 0 0-.96-.96Z"
							/>
						</svg>
						<span class="hidden sm:inline">Night</span>
					{/if}
				</button>
			</div>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[1760px] flex-1 space-y-8 px-4 pt-5 sm:px-6 lg:px-8">
		<!-- Featured Bento Stage: Spotlight + Daily Side Quest + Player Pulse -->
		<HubSpotlight
			games={playableGames}
			{localMetrics}
			cloudSummaries={authState.summaries}
			{playerStats}
			signedIn={authState.user !== null}
			globalPoints={authState.globalPoints}
			onLaunchGame={handleLaunchGame}
			onOpenSignIn={() => {
				pendingGame = null;
				authState.openSignInModal(null, false);
			}}
			onScrollToLeaderboards={() => scrollToSection('leaderboards')}
			onSurpriseMe={handleSurpriseMe}
		/>

		<!-- Game Selection Library -->
		<section id="games" class="space-y-4" aria-label="Available Games">
			<div class="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
				<div class="flex items-baseline gap-2.5">
					<h1 class="text-2xl font-bold tracking-tight text-(--ka-ink)">Games</h1>
					<span
						class="rounded-full border border-(--ka-border) bg-(--ka-subtle) px-2 py-0.5 font-mono text-[11px] font-semibold text-(--ka-ink-secondary) tabular-nums"
					>
						{filteredGames.length}
					</span>
				</div>

				<div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
					<!-- Category Filter Pills -->
					<div
						class="flex items-center gap-1 overflow-x-auto pb-0.5 sm:flex-wrap sm:pb-0"
						role="group"
						aria-label="Filter games by category"
					>
						{#each availableCategories as category (category)}
							<button
								type="button"
								data-testid={`filter-cat-${category.toLowerCase()}`}
								aria-pressed={selectedCategory === category}
								onclick={() => (selectedCategory = category)}
								class={`min-h-8 shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
									selectedCategory === category
										? 'bg-(--ka-ink) text-(--ka-canvas)'
										: 'text-(--ka-ink-secondary) hover:bg-(--ka-subtle) hover:text-(--ka-ink)'
								}`}
							>
								{category}
							</button>
						{/each}
					</div>

					<!-- Search + Sort -->
					<div class="flex items-center gap-2">
						<div class="relative flex-1 sm:w-44 sm:flex-none">
							<svg
								viewBox="0 0 20 20"
								class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-(--ka-ink-muted)"
								fill="none"
								aria-hidden="true"
							>
								<circle cx="9" cy="9" r="5.8" stroke="currentColor" stroke-width="1.6" />
								<path
									d="m13.5 13.5 3.2 3.2"
									stroke="currentColor"
									stroke-width="1.6"
									stroke-linecap="round"
								/>
							</svg>
							<input
								type="search"
								bind:value={searchQuery}
								placeholder="Filter games..."
								aria-label="Filter games"
								data-testid="games-search-input"
								class="h-8 w-full rounded-lg border border-(--ka-border) bg-(--ka-surface) pr-2.5 pl-8 text-xs text-(--ka-ink) placeholder:text-(--ka-ink-muted) focus:border-(--ka-border-strong) focus:outline-none"
							/>
						</div>

						<label class="sr-only" for="games-sort-select">Sort games</label>
						<select
							id="games-sort-select"
							bind:value={sortBy}
							data-testid="games-sort-select"
							class="h-8 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-surface) px-2.5 text-xs font-medium text-(--ka-ink) focus:border-(--ka-border-strong) focus:outline-none"
						>
							<option value="featured">Featured</option>
							<option value="most-played">Most Played</option>
							<option value="unplayed">Unplayed First</option>
							<option value="alphabetical">A–Z</option>
						</select>
					</div>
				</div>
			</div>

			{#if filteredGames.length === 0}
				<div
					class="rounded-xl border border-(--ka-border) bg-(--ka-surface) px-6 py-12 text-center"
					role="status"
				>
					<p class="text-sm font-semibold text-(--ka-ink)">No matching games</p>
					<p class="mt-1 text-xs text-(--ka-ink-secondary)">
						Try another keyword or clear your active category filter.
					</p>
					{#if hasActiveFilters}
						<button
							type="button"
							onclick={resetLibraryFilters}
							class="mt-4 inline-flex h-9 cursor-pointer items-center rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 text-xs font-semibold text-(--ka-ink) transition-colors hover:border-(--ka-border-strong)"
						>
							Reset filters
						</button>
					{/if}
				</div>
			{:else}
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
					{#each filteredGames as game (game.id)}
						{@const cloudSummary = authState.summaries[game.slug]?.resumeSummary}
						{@const metrics = resolveGameMetrics(game.slug, localMetrics, authState.summaries)}
						<GameCard
							{game}
							{metrics}
							statsSummary={cloudSummary ?? null}
							onLaunch={handleLaunchGame}
						/>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Platform & Per-Game Leaderboards -->
		<LeaderboardSection refreshNonce={boardRefreshNonce} />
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
		class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-4 border-t border-(--ka-border) bg-(--ka-hud-panel) backdrop-blur-sm md:hidden"
	>
		<button
			type="button"
			onclick={() => scrollToSection('games')}
			class="flex cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)"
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
		</button>
		<button
			type="button"
			onclick={() => scrollToSection('daily-quest')}
			class="flex cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)"
		>
			<svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" aria-hidden="true">
				<circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5" />
				<circle cx="10" cy="10" r="2.5" stroke="currentColor" stroke-width="1.5" />
			</svg>
			<span>Quest</span>
		</button>
		<button
			type="button"
			onclick={() => scrollToSection('leaderboards')}
			class="flex cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)"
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
		</button>
		{#if authState.user}
			<a
				href={resolve('/profile')}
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
				<span>Profile</span>
			</a>
		{:else}
			<button
				type="button"
				onclick={() => {
					pendingGame = null;
					authState.openSignInModal(null, false);
				}}
				class="flex cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold text-(--ka-ink-secondary) hover:text-(--ka-ink)"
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
				<span>Sign In</span>
			</button>
		{/if}
	</nav>

	{#if quickLaunchOpen}
		{#await import('#lib/platform/ui/QuickLaunchModal.svelte') then { default: QuickLaunchModal }}
			<QuickLaunchModal
				open={quickLaunchOpen}
				games={playableGames}
				onClose={() => (quickLaunchOpen = false)}
				onSelectGame={launchGameProgrammatically}
			/>
		{/await}
	{/if}

	{#if authState.authModalOpen}
		{#await import('#lib/platform/ui/AuthModal.svelte') then { default: AuthModal }}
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
		{/await}
	{/if}

	{#if signOutConfirmOpen && authState.user !== null}
		{#await import('#lib/platform/ui/SignOutModal.svelte') then { default: SignOutModal }}
			<SignOutModal
				open={signOutConfirmOpen && authState.user !== null}
				handle={authState.user?.handle ?? ''}
				loading={authState.loading}
				onCancel={() => {
					signOutConfirmOpen = false;
				}}
				onConfirm={handleConfirmSignOut}
			/>
		{/await}
	{/if}
</div>
