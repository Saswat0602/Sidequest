<script lang="ts">
	import {
		formatDelta,
		formatLapTime,
		type HudState
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import Minimap from '#lib/games/kerb-racing/ui/Minimap.svelte';

	interface Props {
		track: TrackDefinition;
		hud: HudState;
		onTogglePause: () => void;
		onToggleMute: () => void;
	}

	let { track, hud, onTogglePause, onToggleMute }: Props = $props();

	const formattedCurrent = $derived(formatLapTime(hud.currentLapTime));
	const formattedBest = $derived(formatLapTime(hud.bestLapTime));
	const formattedDelta = $derived(formatDelta(hud.liveDelta));
	const deltaAhead = $derived((hud.liveDelta ?? 0) <= 0);
	const redlineActive = $derived(hud.rpmNormalized >= 0.84);

	function handleButtonClick(e: MouseEvent, callback: () => void): void {
		(e.currentTarget as HTMLButtonElement).blur();
		callback();
	}
</script>

<div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
	<!-- Top bar: Timing card + Controls & Minimap -->
	<div class="flex items-start justify-between gap-3">
		<section
			class="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-[#141413]/88 px-3.5 py-2.5 text-[#f4f4f1] backdrop-blur-md"
			aria-label="Lap Timing"
		>
			<div class="flex items-center gap-2.5">
				<span class="h-2.5 w-1 rounded-xs bg-[#b92b27]"></span>
				<span class="text-[11px] font-semibold tracking-[0.16em] text-[#d6d6d0] uppercase">
					{track.name}
				</span>
				<span
					data-testid="lap-counter"
					class="rounded bg-[#252522] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#f4f4f1]"
				>
					LAP {hud.lap}/{hud.targetLaps}
				</span>
				<span class="font-mono text-[11px] text-[#a1a19a]">S{hud.currentSector}/3</span>
			</div>

			<div class="flex items-baseline gap-3">
				<span
					data-testid="lap-timer"
					class="font-mono text-xl font-bold tracking-tight text-white tabular-nums sm:text-2xl"
				>
					{formattedCurrent}
				</span>
				{#if formattedDelta}
					<span
						data-testid="lap-delta"
						class={deltaAhead
							? 'rounded border border-[#5eaa82]/35 bg-[#16261e]/90 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#86cba6] tabular-nums'
							: 'rounded border border-[#e05a55]/35 bg-[#2a1716]/90 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#e88d89] tabular-nums'}
					>
						{formattedDelta}
					</span>
				{/if}
			</div>

			<div class="flex items-center gap-2 text-[11px] text-[#a1a19a]">
				<span class="uppercase">Best</span>
				<span data-testid="best-lap" class="font-mono font-semibold text-[#e6e6e1] tabular-nums">
					{formattedBest}
				</span>
			</div>
		</section>

		<div class="flex flex-col items-end gap-2">
			<div class="pointer-events-auto flex items-center gap-2">
				<button
					type="button"
					data-testid="mute-button"
					aria-pressed={hud.muted}
					onclick={(e) => handleButtonClick(e, onToggleMute)}
					class="rounded-lg border border-white/14 bg-[#141413]/88 px-2.5 py-1.5 text-xs font-semibold text-[#f4f4f1] backdrop-blur-md transition-colors hover:bg-[#252522] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
				>
					{hud.muted ? 'Muted (M)' : 'Audio On (M)'}
				</button>
				<button
					type="button"
					data-testid="pause-button"
					onclick={(e) => handleButtonClick(e, onTogglePause)}
					class="rounded-lg border border-white/14 bg-[#141413]/88 px-2.5 py-1.5 text-xs font-semibold text-[#f4f4f1] backdrop-blur-md transition-colors hover:bg-[#252522] focus-visible:ring-2 focus-visible:ring-[#e05a55] focus-visible:outline-none"
				>
					Pause (Esc)
				</button>
			</div>

			<Minimap {track} playerX={hud.playerX} playerZ={hud.playerZ} />
		</div>
	</div>

	<!-- Transient sector / lap split banner -->
	{#if hud.bannerText}
		<div class="flex justify-center">
			<div
				data-testid="timing-banner"
				class={hud.bannerTone === 'best'
					? 'rounded-full border border-[#5eaa82]/45 bg-[#16261e]/92 px-4 py-1.5 font-mono text-xs font-bold tracking-wider text-[#9ad5b5] shadow-lg backdrop-blur-md'
					: 'rounded-full border border-white/14 bg-[#141413]/92 px-4 py-1.5 font-mono text-xs font-bold tracking-wider text-[#f4f4f1] shadow-lg backdrop-blur-md'}
			>
				{hud.bannerText}
			</div>
		</div>
	{/if}

	<!-- Bottom bar: Control hints + Speed/Gear/Surface cluster -->
	<div class="flex items-end justify-between gap-3">
		<footer
			class="hidden rounded-lg border border-white/12 bg-[#141413]/85 px-3 py-2 text-[11px] text-[#a1a19a] backdrop-blur-md sm:block"
		>
			<span class="font-semibold text-[#f4f4f1]">Drive:</span> WASD / Arrows ·
			<span class="font-semibold text-[#f4f4f1]">Drift:</span> Space ·
			<span class="font-semibold text-[#f4f4f1]">Reset:</span> R ·
			<span class="font-semibold text-[#f4f4f1]">Mute:</span> M ·
			<span class="font-semibold text-[#f4f4f1]">Pause:</span> Esc
		</footer>

		<aside
			class="ml-auto flex min-w-44 flex-col gap-2 rounded-xl border border-white/12 bg-[#141413]/88 p-3.5 text-[#f4f4f1] backdrop-blur-md"
			aria-label="Vehicle Telemetry"
		>
			<div class="flex items-baseline justify-between gap-4">
				<div>
					<span data-testid="speed-value" class="font-mono text-3xl font-bold tabular-nums">
						{hud.speedKmh}
					</span>
					<span class="ml-1 text-xs font-medium text-[#a1a19a]">KM/H</span>
				</div>
				<span
					data-testid="gear-value"
					class="rounded border border-[#b92b27]/45 bg-[#2a1716] px-2 py-0.5 font-mono text-sm font-bold text-[#e88d89]"
				>
					G{hud.gear}
				</span>
			</div>

			<div class="h-1.5 w-full overflow-hidden rounded-full bg-[#2a2a27]">
				<div
					class={`h-full w-full origin-left transition-colors duration-75 ${redlineActive ? 'bg-[#b92b27]' : 'bg-[#eaeae6]'}`}
					style={`transform: scaleX(${hud.rpmNormalized.toFixed(3)})`}
				></div>
			</div>

			<div class="flex items-center justify-between text-[11px] text-[#a1a19a]">
				<span class="uppercase">Surface</span>
				<span
					data-testid="surface-value"
					class={hud.onKerb
						? 'font-semibold text-[#e05a55] uppercase'
						: 'font-medium text-[#e6e6e1] uppercase'}
				>
					{hud.surface.replace('_', ' ')}
				</span>
			</div>
		</aside>
	</div>
</div>
