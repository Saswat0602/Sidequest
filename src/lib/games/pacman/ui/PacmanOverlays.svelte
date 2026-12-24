<script lang="ts">
	import {
		PACMAN_MAZE_OPTIONS,
		PACMAN_THEME_IDS,
		PACMAN_THEME_PALETTES,
		type PacmanMazeId,
		type PacmanThemeId
	} from '#lib/games/pacman/game/maze-variants.js';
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
		mazeId: PacmanMazeId;
		themeId: PacmanThemeId;
		onSelectMaze: (id: PacmanMazeId) => void;
		onSelectTheme: (id: PacmanThemeId) => void;
		onStart: () => void;
		onResume: () => void;
	}

	let {
		phase,
		ready,
		level,
		score,
		dotsEatenRun,
		ghostsEatenRun,
		mazeId,
		themeId,
		onSelectMaze,
		onSelectTheme,
		onStart,
		onResume
	}: Props = $props();

	const isNight = $derived(themeState.mode === 'night');
	const cobaltInk = $derived(isNight ? '#7caae0' : '#1d4675');
	const blinkyInk = $derived(isNight ? '#e05a55' : '#9f221f');
	const activeMazeLabel = $derived(
		PACMAN_MAZE_OPTIONS.find((m) => m.id === mazeId)?.label ?? 'Classic 1980'
	);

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
		class="absolute inset-0 z-30 flex items-center justify-center bg-black/48 p-3"
	>
		<div
			class="w-full max-w-80 border border-(--ka-border) bg-(--ka-surface)/96 p-5 text-center text-(--ka-ink)"
		>
			<div class="mx-auto flex items-center justify-center gap-2.5" aria-hidden="true">
				<svg viewBox="0 0 24 24" class="h-6 w-6">
					<path d="M12 12 L21 7 A10 10 0 1 0 21 17 Z" fill="#f5c948" />
				</svg>
				<span class="h-1.5 w-1.5 rounded-full bg-[#f4cca8]"></span>
				<span class="h-1.5 w-1.5 rounded-full bg-[#f4cca8]"></span>
				<svg viewBox="0 0 24 24" class="h-5 w-5">
					<path
						d="M4 20 V11 A8 8 0 0 1 20 11 V20 L17 17.5 L14.5 20 L12 17.5 L9.5 20 L7 17.5 Z"
						fill="#d94440"
					/>
					<circle cx="9.5" cy="10.5" r="1.6" fill="#ffffff" />
					<circle cx="14.5" cy="10.5" r="1.6" fill="#ffffff" />
					<circle cx="10.2" cy="10.5" r="0.8" fill="#182235" />
					<circle cx="15.2" cy="10.5" r="0.8" fill="#182235" />
				</svg>
			</div>

			<p
				class="mt-3 text-[10px] font-bold tracking-[0.16em] uppercase"
				style={`color: ${cobaltInk};`}
			>
				1980 Maze Arcade
			</p>
			<h1 class="mt-0.5 text-2xl font-bold tracking-tight">Pac-Man</h1>
			<p class="mt-1 text-xs leading-relaxed text-(--ka-ink-secondary)">
				{mazeId === 'classic'
					? 'Canonical 28×31 maze · 244 pellets · ranked classic board.'
					: mazeId === 'speed'
						? 'Express lanes at 1.15× pace · isolated from Classic board.'
						: 'Alternate corridor layout · isolated from Classic board.'}
			</p>

			<div class="mt-3.5 border-t border-(--ka-border) pt-3 text-left">
				<div class="text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase">
					Maze
				</div>
				<div class="mt-1.5 grid grid-cols-3 gap-1">
					{#each PACMAN_MAZE_OPTIONS as opt (opt.id)}
						<button
							type="button"
							data-testid={`pacman-maze-${opt.id}`}
							aria-pressed={mazeId === opt.id}
							onclick={(e) => clickAction(e, () => onSelectMaze(opt.id))}
							class={`min-h-8 cursor-pointer border px-1.5 py-1 text-[11px] font-semibold transition-colors ${
								mazeId === opt.id
									? 'border-[#255387] bg-[#255387] text-white'
									: 'border-(--ka-border) bg-(--ka-subtle) text-(--ka-ink-secondary) hover:text-(--ka-ink)'
							}`}
						>
							{opt.id === 'classic' ? 'Classic' : opt.label}
						</button>
					{/each}
				</div>

				<div
					class="mt-2.5 text-[10px] font-semibold tracking-wider text-(--ka-ink-muted) uppercase"
				>
					Theme
				</div>
				<div class="mt-1.5 grid grid-cols-3 gap-1">
					{#each PACMAN_THEME_IDS as tId (tId)}
						<button
							type="button"
							data-testid={`pacman-theme-${tId}`}
							aria-pressed={themeId === tId}
							onclick={(e) => clickAction(e, () => onSelectTheme(tId))}
							class={`min-h-8 cursor-pointer border px-1.5 py-1 text-[11px] font-semibold transition-colors ${
								themeId === tId
									? 'border-[#255387] bg-(--ka-canvas) text-(--ka-ink)'
									: 'border-(--ka-border) bg-(--ka-subtle) text-(--ka-ink-secondary) hover:text-(--ka-ink)'
							}`}
						>
							{PACMAN_THEME_PALETTES[tId].label.replace('Arcade ', '')}
						</button>
					{/each}
				</div>
			</div>

			<button
				type="button"
				data-testid="pacman-start-btn"
				disabled={!ready}
				onclick={(e) => clickAction(e, onStart)}
				class="mt-4 inline-flex min-h-10 w-full cursor-pointer items-center justify-center bg-[#255387] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#1c4069] disabled:opacity-60"
			>
				{ready ? `Start ${activeMazeLabel}` : 'Loading...'}
			</button>

			<p class="mt-2.5 text-[11px] text-(--ka-ink-muted)">
				WASD / Arrows / Swipe · T AI View · P Pause
			</p>
		</div>
	</div>
{:else if phase === 'PAUSED'}
	<div
		data-testid="pacman-pause-modal"
		role="dialog"
		aria-label="Game Paused"
		class="absolute inset-0 z-30 flex items-center justify-center bg-black/52 p-4"
	>
		<div
			class="w-full max-w-xs border border-(--ka-border) bg-(--ka-surface)/96 p-5 text-center text-(--ka-ink)"
		>
			<h2 class="text-lg font-bold">Paused</h2>
			<p class="mt-1 border-b border-(--ka-border) pb-3 text-xs text-(--ka-ink-secondary)">
				{activeMazeLabel} · Level {level} · Score {formatPacmanScore(score)}
			</p>
			<div class="mt-3 flex flex-col gap-2">
				<button
					type="button"
					data-testid="pacman-resume-btn"
					onclick={(e) => clickAction(e, onResume)}
					class="min-h-10 cursor-pointer bg-[#255387] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-[#1c4069]"
				>
					Resume [P]
				</button>
				<button
					type="button"
					data-testid="pacman-pause-restart-btn"
					onclick={(e) => clickAction(e, onStart)}
					class="min-h-10 cursor-pointer border border-(--ka-border) bg-(--ka-subtle) px-4 py-2 text-xs font-semibold text-(--ka-ink) hover:border-(--ka-border-strong)"
				>
					Restart [R]
				</button>
			</div>
		</div>
	</div>
{:else if phase === 'GAME_OVER'}
	{@const medal = mazeId === 'classic' ? evaluatePacmanMedal(score) : 'none'}
	<div
		data-testid="pacman-gameover-modal"
		role="dialog"
		aria-label="Game Over"
		class="absolute inset-0 z-30 flex items-center justify-center bg-black/58 p-4"
	>
		<div
			class="w-full max-w-xs border border-(--ka-border) bg-(--ka-surface)/96 p-5 text-center text-(--ka-ink)"
		>
			<h2 class="text-xl font-bold" style={`color: ${blinkyInk};`}>Game Over</h2>
			<p class="mt-1 text-xs text-(--ka-ink-secondary)">
				{activeMazeLabel} · Lvl {level} · {dotsEatenRun} dots · {ghostsEatenRun} ghosts
			</p>
			<div
				data-testid="pacman-final-score"
				class="mt-2 border-y border-(--ka-border) py-2 font-mono text-2xl font-bold text-(--ka-ink) tabular-nums"
			>
				{formatPacmanScore(score)}
			</div>
			{#if mazeId !== 'classic'}
				<p class="mt-2 text-[11px] text-(--ka-ink-muted)">
					Alternate maze run — Classic leaderboard unchanged.
				</p>
			{:else if medal !== 'none'}
				<p
					class="mt-2 text-xs font-semibold tracking-wider uppercase"
					style={`color: ${cobaltInk};`}
				>
					{medal} medal
				</p>
			{/if}
			<button
				type="button"
				data-testid="pacman-play-again-btn"
				onclick={(e) => clickAction(e, onStart)}
				class="mt-4 min-h-10 w-full cursor-pointer bg-[#255387] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-[#1c4069]"
			>
				Play Again [Enter]
			</button>
			<NextGameActions currentSlug="pacman" />
		</div>
	</div>
{/if}
