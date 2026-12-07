<script lang="ts">
	import { resolve } from '$app/paths';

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
	role="dialog"
	aria-modal="true"
	aria-labelledby="pause-modal-title"
	data-testid="pause-modal"
	class="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0c0b]/75 p-4 backdrop-blur-sm"
>
	<div
		class="w-full max-w-sm rounded-xl border border-white/12 bg-[#1c1c1a] p-6 text-[#f4f4f1] shadow-2xl"
	>
		<h2 id="pause-modal-title" class="text-lg font-bold tracking-wider uppercase">
			Session Paused
		</h2>
		<p class="mt-1 text-xs text-[#a1a19a]">Physics and lap timer are frozen until you resume.</p>

		<div class="mt-5 flex flex-col gap-2.5">
			<button
				type="button"
				data-testid="resume-button"
				onclick={onResume}
				class="w-full rounded-lg bg-[#b92b27] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				Resume Driving
			</button>

			<button
				type="button"
				data-testid="restart-button"
				onclick={onRestart}
				class="w-full rounded-lg border border-white/14 bg-[#252522] px-4 py-2.5 text-sm font-semibold text-[#f4f4f1] transition-colors hover:bg-[#2f2f2b] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				Restart Session
			</button>

			<button
				type="button"
				onclick={onToggleMute}
				class="w-full rounded-lg border border-white/12 bg-[#181816] px-4 py-2 text-sm font-medium text-[#d6d6d0] transition-colors hover:bg-[#252522] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				{muted ? 'Unmute Audio' : 'Mute Audio'}
			</button>

			{#if canFinishEarly && onFinishEarly}
				<button
					type="button"
					data-testid="finish-early-btn"
					onclick={onFinishEarly}
					class="w-full rounded-lg border border-white/25 bg-[#f4f4f1] px-4 py-2 text-sm font-semibold text-[#141413] transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
				>
					Finish &amp; View Results
				</button>
			{/if}

			<button
				type="button"
				data-testid="quit-menu-btn"
				onclick={onQuitToMenu}
				class="w-full rounded-lg border border-white/10 bg-[#161614] px-4 py-2 text-sm font-medium text-[#a1a19a] transition-colors hover:bg-[#252522] hover:text-[#f4f4f1] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				Quit to Menu
			</button>

			<a
				href={resolve('/')}
				data-testid="pause-hub-link"
				class="block w-full rounded-lg border border-white/10 bg-[#141413] px-4 py-2 text-center text-xs font-semibold text-[#a1a19a] transition-colors hover:bg-[#252522] hover:text-white focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
			>
				← Exit to Game Hub
			</a>
		</div>

		<div class="mt-5 rounded-lg border border-white/10 bg-[#141413] p-3 text-xs text-[#d6d6d0]">
			<div class="font-semibold text-[#f4f4f1]">Controls</div>
			<ul class="mt-1.5 space-y-1 text-[11px] text-[#a1a19a]">
				<li>WASD / Arrows — Throttle, Brake &amp; Steer</li>
				<li>Space — Handbrake Drift · R — Reset to Track</li>
				<li>M — Toggle Audio · Esc / P — Pause</li>
			</ul>
		</div>
	</div>
</div>
