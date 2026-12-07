<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { loadCareerSave } from '#lib/games/kerb-racing/progression/storage.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import { GAME_CATALOG } from '#lib/platform/game-catalog.js';
	import GameCard from '#lib/platform/ui/GameCard.svelte';

	let kerbStatsSummary = $state<string | null>(null);
	const featuredGame = GAME_CATALOG[0];

	onMount(() => {
		const save = loadCareerSave(window.localStorage, TRACK_CATALOG);
		let medals = 0;
		let totalLaps = 0;
		for (const track of TRACK_CATALOG) {
			const rec = save.records[track.id];
			if (!rec) continue;
			if (rec.medal !== 'none') medals += 1;
			totalLaps += rec.completedLaps;
		}
		kerbStatsSummary =
			totalLaps > 0
				? `Career Progress: ${medals}/${TRACK_CATALOG.length} Circuit Medals · ${totalLaps} Laps Completed`
				: 'Career Ready · 4 Circuits · Level 1 Open';
	});

	function scrollToSection(id: string): void {
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
	}
</script>

<div
	data-testid="game-hub"
	class="min-h-dvh w-full overflow-x-hidden bg-[#f5f5f2] text-[#141413] antialiased"
>
	<!-- Top Navigation Bar -->
	<header class="border-b border-[#dcdcd6] bg-[#f5f5f2]/95">
		<div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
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
				<span class="text-sm font-bold tracking-[0.14em] text-[#141413] uppercase">
					Kerb Arcade
				</span>
			</div>

			<nav class="flex items-center gap-2 sm:gap-5" aria-label="Primary Navigation">
				<button
					type="button"
					onclick={() => scrollToSection('games')}
					class="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[#575753] transition-colors hover:text-[#141413] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Library
				</button>
				<button
					type="button"
					onclick={() => scrollToSection('standards')}
					class="hidden cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-[#575753] transition-colors hover:text-[#141413] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none sm:inline-flex"
				>
					Built For Play
				</button>
				{#if featuredGame}
					<a
						href={resolve(featuredGame.route)}
						class="inline-flex min-h-9 items-center rounded-lg bg-[#141413] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white transition-colors hover:bg-[#2b2b28] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
					>
						Launch Game
					</a>
				{/if}
			</nav>
		</div>
	</header>

	<main class="mx-auto max-w-6xl px-4 sm:px-8">
		<!-- Initial Landing Hero -->
		<section class="border-b border-[#dcdcd6] py-12 sm:py-16 lg:py-20" aria-label="Introduction">
			<div class="max-w-3xl">
				<p class="text-xs font-semibold tracking-[0.2em] text-[#b92b27] uppercase">
					Browser Arcade Portal
				</p>
				<h1 class="mt-3 text-4xl font-bold tracking-tight text-[#141413] sm:text-5xl lg:text-6xl">
					Precision browser games, built to run smooth.
				</h1>
				<p class="mt-4 max-w-2xl text-base leading-relaxed text-[#575753] sm:text-lg">
					Pick a title and play straight in WebGL with deterministic 60 Hz physics, low-latency
					controls, and local career progression — zero downloads required.
				</p>

				<div class="mt-7 flex flex-wrap items-center gap-3">
					{#if featuredGame}
						<a
							href={resolve(featuredGame.route)}
							class="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#b92b27] px-6 py-2.5 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f5f2] focus-visible:outline-none"
						>
							Play Kerb Racing →
						</a>
					{/if}
					<button
						type="button"
						onclick={() => scrollToSection('games')}
						class="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#dcdcd6] bg-white px-5 py-2.5 text-xs font-semibold tracking-wider text-[#141413] uppercase transition-colors hover:border-[#b8b8b0] hover:bg-[#ecece8]/60 focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f5f2] focus-visible:outline-none"
					>
						Browse Games ↓
					</button>
				</div>
			</div>

			<!-- Studio Telemetry Metrics Strip -->
			<dl
				class="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#dcdcd6] bg-[#dcdcd6] sm:grid-cols-4"
			>
				<div class="bg-white px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[#72726c] uppercase">
						Active Circuits
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[#141413] tabular-nums">
						{TRACK_CATALOG.length} Biomes
					</dd>
				</div>
				<div class="bg-white px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[#72726c] uppercase">
						Simulation Step
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[#141413] tabular-nums">60 Hz Fixed</dd>
				</div>
				<div class="bg-white px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[#72726c] uppercase">
						Input Support
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[#141413]">Keys &amp; Pad</dd>
				</div>
				<div class="bg-white px-4 py-4 sm:px-5">
					<dt class="text-[11px] font-medium tracking-wider text-[#72726c] uppercase">
						Playable Now
					</dt>
					<dd class="mt-1 font-mono text-xl font-bold text-[#141413] tabular-nums">
						{GAME_CATALOG.length} Title
					</dd>
				</div>
			</dl>
		</section>

		<!-- Game Selection Library -->
		<section id="games" class="py-12 sm:py-14" aria-label="Available Games">
			<div class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<h2 class="text-2xl font-bold tracking-tight text-[#141413]">Game Library</h2>
					<p class="mt-1 text-sm text-[#575753]">
						Select a game below to launch directly into its live viewport.
					</p>
				</div>
				<span class="font-mono text-xs text-[#72726c]">
					{GAME_CATALOG.length} Active · Instant Load
				</span>
			</div>

			<div class="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
				{#each GAME_CATALOG as game (game.id)}
					<GameCard {game} statsSummary={game.id === 'kerb-racing' ? kerbStatsSummary : null} />
				{/each}

				<aside
					class="flex flex-col justify-between rounded-xl border border-[#dcdcd6] bg-[#ecece8]/60 p-6 text-[#575753]"
				>
					<div>
						<span class="text-xs font-semibold tracking-[0.14em] text-[#72726c] uppercase">
							Upcoming Releases
						</span>
						<h3 class="mt-3 text-xl font-bold text-[#141413]">More Arcade Titles Planned</h3>
						<p class="mt-1.5 text-sm leading-relaxed text-[#575753]">
							Additional browser-native games are planned for future drops, each built on an
							isolated engine for fast startup, clean controls, and steady frame pacing.
						</p>
					</div>
					<div class="mt-6 border-t border-[#dcdcd6] pt-4 text-xs text-[#72726c]">
						Kerb Racing is currently live with full 4-circuit career progression.
					</div>
				</aside>
			</div>
		</section>

		<!-- Platform Standards -->
		<section
			id="standards"
			class="border-t border-[#dcdcd6] py-10 sm:py-12"
			aria-label="Platform Standards"
		>
			<div class="grid grid-cols-1 gap-6 sm:grid-cols-3">
				<div>
					<h3 class="text-sm font-bold text-[#141413]">Frame-Rate Independent Physics</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-[#575753]">
						Simulation runs on a fixed 60 Hz step accumulator with exponential camera smoothing so
						handling feels consistent across 60 Hz and 144 Hz screens.
					</p>
				</div>
				<div>
					<h3 class="text-sm font-bold text-[#141413]">Zero-Latency Input Handling</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-[#575753]">
						Keyboard and gamepad states poll cleanly on every animation frame with crisp brake,
						throttle, drift, and reset response.
					</p>
				</div>
				<div>
					<h3 class="text-sm font-bold text-[#141413]">Local Career Persistence</h3>
					<p class="mt-1.5 text-xs leading-relaxed text-[#575753]">
						Best lap times, unlocked tracks, car setups, and circuit medals save automatically in
						your browser with no account wall.
					</p>
				</div>
			</div>
		</section>
	</main>

	<footer class="border-t border-[#dcdcd6] bg-[#ecece8]/50">
		<div
			class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-[#72726c] sm:px-8"
		>
			<span class="font-semibold text-[#141413]">Kerb Arcade</span>
			<span>Clean WebGL browser gaming · Zero downloads</span>
		</div>
	</footer>
</div>
