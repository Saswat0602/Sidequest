<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameManifest } from '#lib/platform/game-catalog.js';
	import GameShellControlsDrawer from '#lib/platform/ui/GameShellControlsDrawer.svelte';

	interface Props {
		game: GameManifest;
		canPause: boolean;
		isPaused: boolean;
		canRestart: boolean;
		isMuted: boolean;
		themeMode: 'day' | 'night';
		isFullscreen: boolean;
		showControls: boolean;
		screenShake: boolean;
		onToggleControls: () => void;
		onCloseControls: () => void;
		onPause: () => void;
		onRestart: () => void;
		onMute: () => void;
		onToggleTheme: () => void;
		onFullscreen: () => void;
		onToggleScreenShake: () => void;
	}

	let {
		game,
		canPause,
		isPaused,
		canRestart,
		isMuted,
		themeMode,
		isFullscreen,
		showControls,
		screenShake,
		onToggleControls,
		onCloseControls,
		onPause,
		onRestart,
		onMute,
		onToggleTheme,
		onFullscreen,
		onToggleScreenShake
	}: Props = $props();

	function handleBtnClick(event: MouseEvent, action: () => void): void {
		if (event.currentTarget instanceof HTMLButtonElement) {
			event.currentTarget.blur();
		}
		action();
	}
</script>

<header
	data-testid="game-shell-bar"
	class="relative z-30 shrink-0 border-b border-(--ka-border) bg-(--ka-surface)/95 backdrop-blur-md"
>
	<div
		class="mx-auto flex w-full max-w-[1760px] flex-nowrap items-center justify-between gap-1.5 overflow-x-auto px-2 py-1 sm:gap-2 sm:px-6 sm:py-1.5 lg:px-8"
	>
		<div class="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2.5">
			<a
				href={resolve('/')}
				data-testid="shell-hub-link"
				aria-label="Game Library"
				class="inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-subtle) hover:text-(--ka-ink) sm:px-2"
			>
				<svg viewBox="0 0 20 20" class="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
					<path
						d="M12.5 5 7.5 10l5 5"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span class="hidden sm:inline">Library</span>
				<span class="sm:hidden">Hub</span>
			</a>

			<span class="h-4 w-px shrink-0 bg-(--ka-border)" aria-hidden="true"></span>

			<div class="flex min-w-0 items-center gap-1.5 sm:gap-2">
				<span
					class="h-3 w-1 shrink-0 rounded-full"
					style={`background-color: ${game.theme.accent};`}
					aria-hidden="true"
				></span>
				<span class="truncate text-xs font-bold tracking-tight text-(--ka-ink) sm:text-sm">
					{game.title}
				</span>
				<span class="hidden truncate text-xs text-(--ka-ink-muted) md:inline">
					· {game.genre}
				</span>
			</div>
		</div>

		<div class="flex shrink-0 flex-nowrap items-center gap-0.5">
			<button
				type="button"
				data-testid="shell-controls-btn"
				aria-expanded={showControls}
				aria-label="Controls and display options"
				onclick={(e) => handleBtnClick(e, onToggleControls)}
				class={`inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors sm:px-2.5 sm:text-xs ${
					showControls
						? 'bg-(--ka-surface) text-(--ka-ink) shadow-xs'
						: 'text-(--ka-ink-secondary) hover:bg-(--ka-surface)/70 hover:text-(--ka-ink)'
				}`}
			>
				<span class="hidden sm:inline">Controls</span>
				<span class="sm:hidden">?</span>
				<span class="hidden font-mono text-[10px] text-(--ka-ink-muted) sm:inline">?</span>
			</button>

			{#if canPause}
				<button
					type="button"
					data-testid="shell-pause-btn"
					aria-label={isPaused ? 'Resume game (P)' : 'Pause game (P)'}
					onclick={(e) => handleBtnClick(e, onPause)}
					class="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface)/70 hover:text-(--ka-ink) sm:px-2.5 sm:text-xs"
				>
					<span>{isPaused ? 'Resume' : 'Pause'}</span>
					<span class="hidden font-mono text-[10px] text-(--ka-ink-muted) sm:inline">P</span>
				</button>
			{/if}

			{#if canRestart}
				<button
					type="button"
					data-testid="shell-restart-btn"
					aria-label="Restart session (R)"
					onclick={(e) => handleBtnClick(e, onRestart)}
					class="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface)/70 hover:text-(--ka-ink) sm:px-2.5 sm:text-xs"
				>
					<span>Restart</span>
					<span class="hidden font-mono text-[10px] text-(--ka-ink-muted) sm:inline">R</span>
				</button>
			{/if}

			<button
				type="button"
				data-testid="shell-mute-btn"
				aria-pressed={isMuted}
				aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
				onclick={(e) => handleBtnClick(e, onMute)}
				class="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface)/70 hover:text-(--ka-ink) sm:px-2.5 sm:text-xs"
			>
				<span>{isMuted ? 'Muted' : 'Audio'}</span>
				<span class="hidden font-mono text-[10px] text-(--ka-ink-muted) sm:inline">M</span>
			</button>

			<button
				type="button"
				data-testid="shell-theme-toggle"
				aria-pressed={themeMode === 'night'}
				onclick={(e) => handleBtnClick(e, onToggleTheme)}
				class="inline-flex min-h-7 cursor-pointer items-center rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface)/70 hover:text-(--ka-ink) sm:px-2.5 sm:text-xs"
			>
				<span class="hidden sm:inline">{themeMode === 'day' ? 'Night mode' : 'Day mode'}</span>
				<span class="sm:hidden">{themeMode === 'day' ? 'Night' : 'Day'}</span>
			</button>

			<button
				type="button"
				data-testid="shell-fullscreen-btn"
				aria-pressed={isFullscreen}
				aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
				onclick={(e) => handleBtnClick(e, onFullscreen)}
				class="hidden min-h-7 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-(--ka-ink-secondary) transition-colors hover:bg-(--ka-surface)/70 hover:text-(--ka-ink) sm:inline-flex"
			>
				<span>{isFullscreen ? 'Exit FS' : 'Full'}</span>
				<span class="font-mono text-[10px] text-(--ka-ink-muted)">F</span>
			</button>
		</div>
	</div>

	{#if showControls}
		<GameShellControlsDrawer {game} {screenShake} {onToggleScreenShake} onClose={onCloseControls} />
	{/if}
</header>
