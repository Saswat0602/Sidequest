<script lang="ts">
	import { evaluatePacmanMedal, formatPacmanScore } from '#lib/games/pacman/game/rules.js';
	import type { GamePhase } from '#lib/games/pacman/game/types.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import NextGameActions from '#lib/platform/ui/NextGameActions.svelte';

	interface Props {
		phase: GamePhase;
		ready: boolean;
		level: number;
		score: number;
		dotsEatenRun: number;
		ghostsEatenRun: number;
		onStart: () => void;
		onResume: () => void;
	}

	let { phase, ready, level, score, dotsEatenRun, ghostsEatenRun, onStart, onResume }: Props =
		$props();

	const isNight = $derived(themeState.mode === 'night');
	const cobaltInk = $derived(isNight ? '#7caae0' : '#1d4675');
	const blinkyInk = $derived(isNight ? '#e05a55' : '#9f221f');
	const pinkyInk = $derived(isNight ? '#e594d4' : '#8c3179');
	const inkyInk = $derived(isNight ? '#7cd7ef' : '#1b657a');
	const clydeInk = $derived(isNight ? '#db8c5a' : '#8a4419');

	function clickAction(event: MouseEvent, fn: () => void): void {
		if (event.currentTarget instanceof HTMLButtonElement) {
			event.currentTarget.blur();
		}
		fn();
	}
</script>

{#if phase === 'MENU'}
	<div
		data-testid="pacman-menu"
		class="absolute inset-0 z-20 flex items-center justify-center bg-black/75 p-4"
	>
		<div
			class="w-full max-w-xs rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl"
		>
			<p
				class="text-[11px] font-semibold tracking-[0.16em] uppercase"
				style={`color: ${cobaltInk};`}
			>
				1980 Arcade Edition
			</p>
			<h1 class="mt-1 text-2xl font-bold tracking-tight">Pac-Man</h1>
			<ul
				class="mt-3.5 space-y-1.5 rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-3 text-left text-xs"
			>
				<li class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[#d94440]"></span>
					<strong style={`color: ${blinkyInk};`}>BLINKY</strong>
					<span class="text-(--ka-ink-secondary)">Direct + Elroy</span>
				</li>
				<li class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[#e594d4]"></span>
					<strong style={`color: ${pinkyInk};`}>PINKY</strong>
					<span class="text-(--ka-ink-secondary)">4 Ahead (UP Bug)</span>
				</li>
				<li class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[#4eaec9]"></span>
					<strong style={`color: ${inkyInk};`}>INKY</strong>
					<span class="text-(--ka-ink-secondary)">Vector Doubling</span>
				</li>
				<li class="flex items-center gap-2">
					<span class="h-2.5 w-2.5 rounded-full bg-[#d9843b]"></span>
					<strong style={`color: ${clydeInk};`}>CLYDE</strong>
					<span class="text-(--ka-ink-secondary)">8-Tile Shy Radius</span>
				</li>
			</ul>
			<p class="mt-3 text-[11px] text-(--ka-ink-secondary)">
				WASD / Arrows / Swipe · T AI Debug · P Pause
			</p>
			<button
				type="button"
				data-testid="pacman-start-btn"
				disabled={!ready}
				onclick={(e) => clickAction(e, onStart)}
				class="mt-4 inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-[#255387] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#1c4069] disabled:opacity-60"
			>
				{ready ? 'Start Game' : 'Loading...'}
			</button>
		</div>
	</div>
{:else if phase === 'PAUSED'}
	<div
		data-testid="pacman-pause-modal"
		role="dialog"
		aria-label="Game Paused"
		class="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4"
	>
		<div
			class="w-full max-w-xs rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl"
		>
			<h2 class="text-lg font-bold">Paused</h2>
			<p class="mt-1 text-xs text-(--ka-ink-secondary)">
				Level {level} · Score {formatPacmanScore(score)}
			</p>
			<div class="mt-4 flex flex-col gap-2">
				<button
					type="button"
					data-testid="pacman-resume-btn"
					onclick={(e) => clickAction(e, onResume)}
					class="min-h-10 cursor-pointer rounded-lg bg-[#255387] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-[#1c4069]"
				>
					Resume [P]
				</button>
				<button
					type="button"
					data-testid="pacman-pause-restart-btn"
					onclick={(e) => clickAction(e, onStart)}
					class="min-h-10 cursor-pointer rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-xs font-semibold text-(--ka-ink) hover:border-(--ka-border-strong)"
				>
					Restart [R]
				</button>
			</div>
		</div>
	</div>
{:else if phase === 'GAME_OVER'}
	{@const medal = evaluatePacmanMedal(score)}
	<div
		data-testid="pacman-gameover-modal"
		role="dialog"
		aria-label="Game Over"
		class="absolute inset-0 z-20 flex items-center justify-center bg-black/78 p-4"
	>
		<div
			class="w-full max-w-xs rounded-xl border border-(--ka-border) bg-(--ka-surface) p-5 text-center text-(--ka-ink) shadow-xl"
		>
			<h2 class="text-xl font-bold" style={`color: ${blinkyInk};`}>Game Over</h2>
			<p class="mt-1.5 text-xs text-(--ka-ink-secondary)">
				Level {level} · {dotsEatenRun} dots · {ghostsEatenRun} ghosts
			</p>
			<div
				data-testid="pacman-final-score"
				class="mt-2 font-mono text-2xl font-bold text-(--ka-ink) tabular-nums"
			>
				{formatPacmanScore(score)}
			</div>
			{#if medal !== 'none'}
				<p
					class="mt-1 text-xs font-semibold tracking-wider uppercase"
					style={`color: ${cobaltInk};`}
				>
					{medal} medal
				</p>
			{/if}
			<button
				type="button"
				data-testid="pacman-play-again-btn"
				onclick={(e) => clickAction(e, onStart)}
				class="mt-4 min-h-10 w-full cursor-pointer rounded-lg bg-[#255387] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-[#1c4069]"
			>
				Play Again [Enter]
			</button>
			<NextGameActions currentSlug="pacman" />
		</div>
	</div>
{/if}
