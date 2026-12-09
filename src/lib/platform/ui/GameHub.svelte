<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		extractKerbMetrics,
		kerbProgressClient
	} from '#lib/games/kerb-racing/progression/storage.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import { dashSaveDescriptor, extractDashMetrics } from '#lib/games/neon-dash/progression/save.js';
	import { extractPongMetrics, parseSave } from '#lib/games/ping-pong/progression/state.js';
	import { authState } from '#lib/platform/auth/client-auth.svelte.js';
	import {
		GAME_CATALOG,
		type GameCategory,
		type GameManifest
	} from '#lib/platform/game-catalog.js';
	import { createGameProgressClient } from '#lib/platform/progression/game-storage.js';
	import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';
	import { getBrowserSessionStorage, readRawStorage } from '#lib/platform/storage/json-storage.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import AuthModal from '#lib/platform/ui/AuthModal.svelte';
	import GameCard from '#lib/platform/ui/GameCard.svelte';
	import LeaderboardSection from '#lib/platform/ui/LeaderboardSection.svelte';

	let kerbStatsSummary = $state<string | null>(null);
	let localMetrics = $state<Readonly<Record<string, UnifiedGameMetrics>>>({});
	let selectedCategory = $state<'All' | GameCategory>('All');
	let pendingGame = $state<GameManifest | null>(null);
	let boardRefreshNonce = $state(0);
	const featuredGame = GAME_CATALOG.find((game) => game.slug === 'kerb-racing')!;
	const dashProgressClient = createGameProgressClient(dashSaveDescriptor);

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

	function refreshLocalStatsSummary(): void {
		const kerbSave = kerbProgressClient.loadLocal();
		const summary = kerbProgressClient.descriptor.summarize(kerbSave);
		const dashSave = dashProgressClient.loadLocal();
		let pongMetrics = extractPongMetrics(parseSave({}));
		const pongRaw = readRawStorage(
			'sq_game_v1_ping-pong/' + (authState.user?.id ?? 'guest'),
			getBrowserSessionStorage()
		);
		if (pongRaw) {
			try {
				pongMetrics = extractPongMetrics(parseSave(JSON.parse(pongRaw)));
			} catch {
				// Ignore corrupted guest session entry
			}
		}

		localMetrics = {
			'kerb-racing': extractKerbMetrics(kerbSave, TRACK_CATALOG),
			'neon-dash': extractDashMetrics(dashSave),
			'ping-pong': pongMetrics
		};

		const cloudSummary = authState.summaries['kerb-racing']?.resumeSummary;
		if (authState.user && cloudSummary) {
			kerbStatsSummary = `Cloud Resume: ${cloudSummary}`;
			return;
		}
		kerbStatsSummary =
			summary === 'Club Circuit Ready'
				? 'Guest Session Ready · 4 Circuits · Sign in to save across sessions'
				: `Session Guest: ${summary} (clears when tab closes)`;
	}

	function handleLaunchGame(game: GameManifest, event?: MouseEvent): void {
		if (authState.canLaunchDirectly()) {
			return;
		}
		event?.preventDefault();
		pendingGame = game;
		authState.openSignInModal(game.route, true);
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
	class="min-h-dvh w-full overflow-x-hidden bg-[var(--ka-canvas)] text-[var(--ka-ink)] antialiased transition-colors duration-200"
>
	<!-- Top Navigation Bar -->
	<header class="border-b border-[var(--ka-border)] bg-[var(--ka-canvas)]">
		<div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
			<div class="flex items-center gap-3">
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

			<nav class="flex items-center gap-2 sm:gap-4" aria-label="Primary Navigation">
				<button
					type="button"
					onclick={() => scrollToSection('games')}
					class="hidden cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ka-ink-secondary)] transition-colors hover:text-[var(--ka-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:outline-none sm:inline-flex"
				>
					Library
				</button>
				<button
					type="button"
					onclick={() => scrollToSection('leaderboards')}
					class="hidden cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ka-ink-secondary)] transition-colors hover:text-[var(--ka-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:outline-none sm:inline-flex"
				>
					Leaderboards
				</button>
				<button
					type="button"
					onclick={() => scrollToSection('standards')}
					class="hidden cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ka-ink-secondary)] transition-colors hover:text-[var(--ka-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:outline-none sm:inline-flex"
				>
					Built For Play
				</button>

				{#if authState.user}
					<button
						type="button"
						data-testid="auth-button"
						onclick={() => {
							void authState.logout().then(() => {
								refreshLocalStatsSummary();
								boardRefreshNonce += 1;
							});
						}}
						class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
						title="Click to sign out"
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

				{#if featuredGame}
					<a
						href={resolve(featuredGame.route)}
						data-testid="nav-launch-btn"
						onclick={(e) => handleLaunchGame(featuredGame, e)}
						class="inline-flex min-h-9 items-center rounded-lg bg-[var(--ka-cta-bg)] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-[var(--ka-cta-ink)] transition-colors hover:bg-[var(--ka-cta-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:outline-none"
					>
						Launch Game
					</a>
				{/if}
			</nav>
		</div>
	</header>

	<main class="mx-auto max-w-6xl px-4 sm:px-8">
		<!-- Initial Landing Hero -->
		<section
			class="border-b border-[var(--ka-border)] py-12 sm:py-16 lg:py-20"
			aria-label="Introduction"
		>
			<div class="max-w-3xl">
				<p class="text-xs font-semibold tracking-[0.2em] text-[var(--ka-ink-muted)] uppercase">
					Browser Arcade Portal
				</p>
				<h1
					class="mt-3 text-4xl font-bold tracking-tight text-[var(--ka-ink)] sm:text-5xl lg:text-6xl"
				>
					Precision browser games, built to run smooth.
				</h1>
				<p
					class="mt-4 max-w-2xl text-base leading-relaxed text-[var(--ka-ink-secondary)] sm:text-lg"
				>
					Each title runs in its own isolated engine and palette with deterministic 60 Hz physics,
					low-latency controls, and local progression — zero downloads required.
				</p>

				<div class="mt-7 flex flex-wrap items-center gap-3">
					{#if featuredGame}
						<a
							href={resolve(featuredGame.route)}
							data-testid="hero-play-btn"
							onclick={(e) => handleLaunchGame(featuredGame, e)}
							style={`background-color: ${featuredGame.theme.accent};`}
							class="inline-flex min-h-11 items-center justify-center rounded-lg px-6 py-2.5 text-xs font-semibold tracking-wider text-white uppercase transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ka-canvas)] focus-visible:outline-none"
						>
							Play Kerb Racing →
						</a>
					{/if}
					<button
						type="button"
						onclick={() => scrollToSection('games')}
						class="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-5 py-2.5 text-xs font-semibold tracking-wider text-[var(--ka-ink)] uppercase transition-colors hover:border-[var(--ka-border-strong)] focus-visible:ring-2 focus-visible:ring-[var(--ka-border-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ka-canvas)] focus-visible:outline-none"
					>
						Browse Games ↓
					</button>
				</div>
			</div>

			<!-- Studio Telemetry Metrics Strip -->
			<dl
				class="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--ka-border)] bg-[var(--ka-border)] sm:grid-cols-4"
			>
				<div class="bg-[var(--ka-surface)] px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[var(--ka-ink-muted)] uppercase">
						Active Circuits
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[var(--ka-ink)] tabular-nums">
						{TRACK_CATALOG.length} Biomes
					</dd>
				</div>
				<div class="bg-[var(--ka-surface)] px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[var(--ka-ink-muted)] uppercase">
						Simulation Step
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[var(--ka-ink)] tabular-nums">
						60 Hz Fixed
					</dd>
				</div>
				<div class="bg-[var(--ka-surface)] px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[var(--ka-ink-muted)] uppercase">
						Theme Mode
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[var(--ka-ink)]">
						{themeState.mode === 'night' ? 'Night Carbon' : 'Day Studio'}
					</dd>
				</div>
				<div class="bg-[var(--ka-surface)] px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[var(--ka-ink-muted)] uppercase">
						Playable Now
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[var(--ka-ink)] tabular-nums">
						{GAME_CATALOG.length}
						{GAME_CATALOG.length === 1 ? 'Title' : 'Titles'}
					</dd>
				</div>
			</dl>
		</section>

		<!-- Game Selection Library -->
		<section id="games" class="py-12 sm:py-14" aria-label="Available Games">
			<div class="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 class="text-2xl font-bold tracking-tight text-[var(--ka-ink)]">Game Library</h2>
					<p class="mt-1 text-sm text-[var(--ka-ink-secondary)]">
						Each game carries its own isolated controls, color identity, and save records.
					</p>
				</div>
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

			<div class="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
				{#each filteredGames as game (game.id)}
					{@const cloudSummary = authState.summaries[game.slug]?.resumeSummary}
					{@const cloudMetrics = authState.summaries[game.slug]?.metrics}
					<GameCard
						{game}
						metrics={cloudMetrics ?? localMetrics[game.slug] ?? null}
						statsSummary={game.id === 'kerb-racing'
							? kerbStatsSummary
							: cloudSummary
								? `Cloud Resume: ${cloudSummary}`
								: null}
						onLaunch={handleLaunchGame}
					/>
				{/each}

				<aside
					class="flex flex-col justify-between rounded-xl border border-[var(--ka-border)] bg-[var(--ka-subtle)] p-6 text-[var(--ka-ink-secondary)]"
				>
					<div>
						<span
							class="text-xs font-semibold tracking-[0.14em] text-[var(--ka-ink-muted)] uppercase"
						>
							Upcoming Releases
						</span>
						<h3 class="mt-3 text-xl font-bold text-[var(--ka-ink)]">More Arcade Titles Planned</h3>
						<p class="mt-1.5 text-sm leading-relaxed text-[var(--ka-ink-secondary)]">
							Future browser titles will ship with their own dedicated game mechanics and distinct
							editorial color identity — never one repetitive look across every game.
						</p>
					</div>
					<div
						class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ka-border)] pt-4 text-xs text-[var(--ka-ink-muted)]"
					>
						<span>Kerb Racing is currently live with 4 circuits.</span>
						<span class="flex items-center gap-1.5" aria-hidden="true">
							<span class="h-2.5 w-2.5 rounded-full bg-[#b92b27]"></span>
							<span class="h-2.5 w-2.5 rounded-full bg-[#1f6e4a]"></span>
							<span class="h-2.5 w-2.5 rounded-full bg-[#255387]"></span>
							<span class="h-2.5 w-2.5 rounded-full bg-[#a95826]"></span>
						</span>
					</div>
				</aside>
			</div>
		</section>

		<!-- Platform & Per-Game Leaderboards -->
		<LeaderboardSection refreshNonce={boardRefreshNonce} />

		<!-- Platform Standards -->
		<section
			id="standards"
			class="border-t border-[var(--ka-border)] py-10 sm:py-12"
			aria-label="Platform Standards"
		>
			<div class="grid grid-cols-1 gap-6 sm:grid-cols-3">
				<div>
					<h3 class="text-sm font-bold text-[var(--ka-ink)]">Frame-Rate Independent Physics</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-[var(--ka-ink-secondary)]">
						Simulation runs on a fixed 60 Hz step accumulator with exponential camera smoothing so
						handling feels consistent across 60 Hz and 144 Hz screens.
					</p>
				</div>
				<div>
					<h3 class="text-sm font-bold text-[var(--ka-ink)]">Zero-Latency Input Handling</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-[var(--ka-ink-secondary)]">
						Keyboard and gamepad states poll cleanly on every animation frame with crisp brake,
						throttle, drift, and reset response.
					</p>
				</div>
				<div>
					<h3 class="text-sm font-bold text-[var(--ka-ink)]">Day &amp; Night Visual Modes</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-[var(--ka-ink-secondary)]">
						Switch comfortably between Warm Alabaster Day and Neutral Matte Carbon Night across the
						hub and in-game telemetry.
					</p>
				</div>
			</div>
		</section>
	</main>

	<footer class="border-t border-[var(--ka-border)] bg-[var(--ka-subtle)]">
		<div
			class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-[var(--ka-ink-muted)] sm:px-8"
		>
			<span class="font-semibold text-[var(--ka-ink)]">Side Quest</span>
			<span>Clean WebGL browser gaming · Zero downloads</span>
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
				void goto(resolve(target.route));
			}
		}}
		onPlayAsGuest={() => {
			const target = pendingGame;
			pendingGame = null;
			authState.activateGuestSession();
			refreshLocalStatsSummary();
			if (target) {
				void goto(resolve(target.route));
			}
		}}
	/>
</div>
