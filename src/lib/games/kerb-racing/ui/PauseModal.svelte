<script lang="ts">
	import { resolve } from '$app/paths';
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';

	interface Props {
		muted: boolean;
		canFinishEarly?: boolean;
		onResume: () => void;
		onRestart: () => void;
		onToggleMute: () => void;
		onFinishEarly?: () => void;
		onQuitToMenu: () => void;
	}

	let {
		muted,
		canFinishEarly = false,
		onResume,
		onRestart,
		onToggleMute,
		onFinishEarly,
		onQuitToMenu
	}: Props = $props();
</script>

<div
	use:trapFocus={{}}
	tabindex="-1"
	role="dialog"
	aria-modal="true"
	aria-labelledby="pause-modal-title"
	data-testid="pause-modal"
	class="absolute inset-0 z-20 flex items-center justify-center bg-[var(--ka-hud-scrim)] p-4 backdrop-blur-sm"
>
	<div
		class="w-full max-w-sm rounded-xl border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] p-6 text-[var(--ka-hud-ink)] shadow-2xl"
	>
		<h2 id="pause-modal-title" class="text-lg font-bold tracking-wider uppercase">
			Session Paused
		</h2>
		<p class="mt-1 text-xs text-[var(--ka-hud-secondary)]">
			Physics and lap timer are frozen until you resume.
		</p>

		<div class="mt-5 flex flex-col gap-2.5">
			<button
				type="button"
				data-testid="resume-button"
				onclick={onResume}
				class="w-full rounded-lg bg-[#b92b27] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Resume Driving
			</button>

			<button
				type="button"
				data-testid="restart-button"
				onclick={onRestart}
				class="w-full rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--ka-hud-ink)] transition-colors hover:border-[var(--ka-border-strong)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Restart Session
			</button>

			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					onclick={onToggleMute}
					class="rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] px-3 py-2 text-xs font-semibold text-[var(--ka-hud-ink)] transition-colors hover:bg-[var(--ka-hud-elevated)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{muted ? 'Unmute Audio' : 'Mute Audio'}
				</button>

				<button
					type="button"
					data-testid="pause-theme-toggle"
					aria-pressed={themeState.mode === 'night'}
					onclick={toggleThemeMode}
					class="rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] px-3 py-2 text-xs font-semibold text-[var(--ka-hud-ink)] transition-colors hover:bg-[var(--ka-hud-elevated)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{themeState.mode === 'night' ? 'Theme: Night' : 'Theme: Day'}
				</button>
			</div>

			{#if canFinishEarly && onFinishEarly}
				<button
					type="button"
					data-testid="finish-early-btn"
					onclick={onFinishEarly}
					class="w-full rounded-lg bg-[var(--ka-cta-bg)] px-4 py-2 text-sm font-semibold text-[var(--ka-cta-ink)] transition-colors hover:bg-[var(--ka-cta-hover)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Finish &amp; View Results
				</button>
			{/if}

			<button
				type="button"
				data-testid="quit-menu-btn"
				onclick={onQuitToMenu}
				class="w-full rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] px-4 py-2 text-sm font-medium text-[var(--ka-hud-secondary)] transition-colors hover:bg-[var(--ka-hud-elevated)] hover:text-[var(--ka-hud-ink)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Quit to Menu
			</button>

			<a
				href={resolve('/')}
				data-testid="pause-hub-link"
				class="block w-full rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] px-4 py-2 text-center text-xs font-semibold text-[var(--ka-hud-secondary)] transition-colors hover:text-[var(--ka-hud-ink)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				← Exit to Game Hub
			</a>
		</div>

		<div
			class="mt-5 rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] p-3 text-xs text-[var(--ka-hud-ink)]"
		>
			<div class="font-semibold">Controls</div>
			<ul class="mt-1.5 space-y-1 text-[11px] text-[var(--ka-hud-secondary)]">
				<li>WASD / Arrows — Throttle, Brake &amp; Steer</li>
				<li>Space — Handbrake Drift · R — Reset to Track</li>
				<li>M — Toggle Audio · P — Pause</li>
			</ul>
		</div>
	</div>
</div>
