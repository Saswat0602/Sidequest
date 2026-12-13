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
	class="relative z-30 shrink-0 border-b border-[var(--ka-border)] bg-[var(--ka-surface)]/95 backdrop-blur-md"
>
	<div
		class="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6"
	>
		<div class="flex min-w-0 items-center gap-2 sm:gap-3">
			<a
				href={resolve('/')}
				data-testid="shell-hub-link"
				aria-label="Game Library"
				class="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
			>
				<span aria-hidden="true">←</span>
				<span class="hidden sm:inline">Game Library</span>
				<span class="sm:hidden">Hub</span>
			</a>

			<div class="flex min-w-0 items-center gap-2">
				<span
					class="h-2.5 w-1 shrink-0 rounded-xs"
					style={`background-color: ${game.theme.accent};`}
					aria-hidden="true"
				></span>
				<span class="truncate text-xs font-bold tracking-wide text-[var(--ka-ink)] sm:text-sm">
					{game.title}
				</span>
				<span
					class="hidden rounded border border-[var(--ka-border)] bg-[var(--ka-subtle)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--ka-ink-muted)] uppercase md:inline-block"
				>
					{game.inputSupport.badge}
				</span>
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			<button
				type="button"
				data-testid="shell-controls-btn"
				aria-expanded={showControls}
				aria-label="Controls and display options"
				onclick={(e) => handleBtnClick(e, onToggleControls)}
				class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
			>
				<span>Controls</span>
				<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">?</span>
			</button>

			{#if canPause}
				<button
					type="button"
					data-testid="shell-pause-btn"
					aria-label={isPaused ? 'Resume game (P)' : 'Pause game (P)'}
					onclick={(e) => handleBtnClick(e, onPause)}
					class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
				>
					<span>{isPaused ? 'Resume' : 'Pause'}</span>
					<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">P</span>
				</button>
			{/if}

			{#if canRestart}
				<button
					type="button"
					data-testid="shell-restart-btn"
					aria-label="Restart session (R)"
					onclick={(e) => handleBtnClick(e, onRestart)}
					class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
				>
					<span>Restart</span>
					<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">R</span>
				</button>
			{/if}

			<button
				type="button"
				data-testid="shell-mute-btn"
				aria-pressed={isMuted}
				aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
				onclick={(e) => handleBtnClick(e, onMute)}
				class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
			>
				<span>{isMuted ? 'Muted' : 'Audio'}</span>
				<span class="hidden font-mono text-[10px] text-[var(--ka-ink-muted)] sm:inline">M</span>
			</button>

			<button
				type="button"
				data-testid="shell-theme-toggle"
				aria-pressed={themeMode === 'night'}
				onclick={(e) => handleBtnClick(e, onToggleTheme)}
				class="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)]"
			>
				{themeMode === 'day' ? 'Night mode' : 'Day mode'}
			</button>

			<button
				type="button"
				data-testid="shell-fullscreen-btn"
				aria-pressed={isFullscreen}
				aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
				onclick={(e) => handleBtnClick(e, onFullscreen)}
				class="hidden min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ka-border)] bg-[var(--ka-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ka-ink)] transition-colors hover:border-[var(--ka-border-strong)] sm:inline-flex"
			>
				<span>{isFullscreen ? 'Exit FS' : 'Full'}</span>
				<span class="font-mono text-[10px] text-[var(--ka-ink-muted)]">F</span>
			</button>
		</div>
	</div>

	{#if showControls}
		<GameShellControlsDrawer {game} {screenShake} {onToggleScreenShake} onClose={onCloseControls} />
	{/if}
</header>
