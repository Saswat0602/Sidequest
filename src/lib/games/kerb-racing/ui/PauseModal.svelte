<script lang="ts">
	import { resolve } from '$app/paths';
	import { trapFocus } from '#lib/platform/ui/focus-trap.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';

	interface Props {
		muted: boolean;
		canFinishEarly?: boolean;
		completedLapsCount?: number;
		onResume: () => void;
		onRestart: () => void;
		onToggleMute: () => void;
		onFinishEarly?: () => void;
		onQuitToMenu: () => void;
	}

	let {
		muted,
		canFinishEarly = false,
		completedLapsCount = 0,
		onResume,
		onRestart,
		onToggleMute,
		onFinishEarly,
		onQuitToMenu
	}: Props = $props();

	let confirmingRetire = $state(false);
</script>

<div
	use:trapFocus={{}}
	tabindex="-1"
	role="dialog"
	aria-modal="true"
	aria-labelledby="pause-modal-title"
	data-testid="pause-modal"
	class="absolute inset-0 z-20 flex items-center justify-center bg-(--ka-hud-scrim) p-4 backdrop-blur-sm"
>
	<div
		class="w-full max-w-sm rounded-xl border border-(--ka-hud-border) bg-(--ka-hud-card) p-6 text-(--ka-hud-ink) shadow-2xl"
	>
		<h2 id="pause-modal-title" class="text-lg font-bold tracking-wider uppercase">
			Session Paused
		</h2>
		<p class="mt-1 text-xs text-(--ka-hud-secondary)">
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
				class="w-full rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-elevated) px-4 py-2.5 text-sm font-semibold text-(--ka-hud-ink) transition-colors hover:border-(--ka-border-strong) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Restart Session
			</button>

			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					onclick={onToggleMute}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-3 py-2 text-xs font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{muted ? 'Unmute Audio' : 'Mute Audio'}
				</button>

				<button
					type="button"
					data-testid="pause-theme-toggle"
					aria-pressed={themeState.mode === 'night'}
					onclick={toggleThemeMode}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-3 py-2 text-xs font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{themeState.mode === 'night' ? 'Theme: Night' : 'Theme: Day'}
				</button>
			</div>

			{#if canFinishEarly && onFinishEarly}
				{#if completedLapsCount === 0 && confirmingRetire}
					<div class="grid grid-cols-2 gap-2">
						<button
							type="button"
							data-testid="cancel-retire-btn"
							onclick={() => (confirmingRetire = false)}
							class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-3 py-2 text-xs font-semibold text-(--ka-hud-secondary) transition-colors hover:text-(--ka-hud-ink) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
						>
							Keep Driving
						</button>
						<button
							type="button"
							data-testid="confirm-retire-btn"
							onclick={() => {
								confirmingRetire = false;
								onFinishEarly();
							}}
							class="rounded-lg bg-[#b92b27] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
						>
							Confirm DNF
						</button>
					</div>
				{:else}
					<button
						type="button"
						data-testid="finish-early-btn"
						onclick={() => {
							if (completedLapsCount === 0) confirmingRetire = true;
							else onFinishEarly();
						}}
						class="w-full rounded-lg bg-(--ka-cta-bg) px-4 py-2 text-sm font-semibold text-(--ka-cta-ink) transition-colors hover:bg-(--ka-cta-hover) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
					>
						{completedLapsCount === 0 ? 'Retire & View Results (DNF)' : 'Finish & View Results'}
					</button>
				{/if}
			{/if}

			<button
				type="button"
				data-testid="quit-menu-btn"
				onclick={onQuitToMenu}
				class="w-full rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-4 py-2 text-sm font-medium text-(--ka-hud-secondary) transition-colors hover:bg-(--ka-hud-elevated) hover:text-(--ka-hud-ink) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Quit to Menu
			</button>

			<a
				href={resolve('/')}
				data-testid="pause-hub-link"
				class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-elevated) px-4 py-2 text-xs font-semibold text-(--ka-hud-secondary) transition-colors hover:text-(--ka-hud-ink) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				<svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
					<path
						d="M12.5 5 7.5 10l5 5"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span>Exit to Library</span>
			</a>
		</div>

		<div
			class="mt-5 rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-elevated) p-3 text-xs text-(--ka-hud-ink)"
		>
			<div class="font-semibold">Controls</div>
			<ul class="mt-1.5 space-y-1 text-[11px] text-(--ka-hud-secondary)">
				<li>WASD / Arrows — Throttle, Brake &amp; Steer</li>
				<li>Q / E — Shift Down / Up (Manual Transmission)</li>
				<li>Space — Handbrake Drift · C — Cycle Camera</li>
				<li>Backspace — Rewind (Time Trial) · R — Reset to Track</li>
				<li>M — Toggle Audio · P — Pause</li>
			</ul>
		</div>
	</div>
</div>
