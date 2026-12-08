<script lang="ts">
	import {
		formatDelta,
		formatLapTime,
		type HudState
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import CountdownOverlay from '#lib/games/kerb-racing/ui/CountdownOverlay.svelte';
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
			class="flex flex-col gap-1.5 rounded-xl border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] px-3.5 py-2.5 text-[var(--ka-hud-ink)] backdrop-blur-md"
			aria-label="Lap Timing"
		>
			<div class="flex items-center gap-2.5">
				<span class="h-2.5 w-1 rounded-xs bg-[#b92b27]"></span>
				<span
					class="text-[11px] font-semibold tracking-[0.16em] text-[var(--ka-hud-secondary)] uppercase"
				>
					{track.name}
				</span>
				<span
					data-testid="lap-counter"
					class="rounded bg-[var(--ka-hud-elevated)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ka-hud-ink)]"
				>
					LAP {hud.lap}/{hud.targetLaps}
				</span>
				{#if hud.mode === 'race' && hud.gridCount > 1}
					<span
						data-testid="race-position"
						class="rounded bg-[#b92b27] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white"
					>
						P{hud.position}/{hud.gridCount}
					</span>
				{/if}
				<span class="font-mono text-[11px] text-[var(--ka-hud-secondary)]">
					S{hud.currentSector}/3
				</span>
			</div>

			<div class="flex items-baseline gap-3">
				<span
					data-testid="lap-timer"
					class="font-mono text-xl font-bold tracking-tight text-[var(--ka-hud-ink)] tabular-nums sm:text-2xl"
				>
					{formattedCurrent}
				</span>
				{#if formattedDelta}
					<span
						data-testid="lap-delta"
						class="rounded border px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums"
						style={deltaAhead
							? 'background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);'
							: 'background-color: var(--ka-warn-bg); border-color: var(--ka-warn-border); color: var(--ka-warn-ink);'}
					>
						{formattedDelta}
					</span>
				{/if}
			</div>

			<div
				class="flex items-center justify-between gap-2 text-[11px] text-[var(--ka-hud-secondary)]"
			>
				<div class="flex items-center gap-2">
					<span class="uppercase">Best</span>
					<span
						data-testid="best-lap"
						class="font-mono font-semibold text-[var(--ka-hud-ink)] tabular-nums"
					>
						{formattedBest}
					</span>
				</div>
				{#if hud.slipstreaming}
					<span
						data-testid="slipstream-badge"
						class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
						style="background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);"
					>
						Slipstream
					</span>
				{:else if hud.mode === 'race' && hud.gridCount > 1}
					<span class="font-mono text-[10px] tabular-nums">
						{hud.position === 1 ? 'LEADER' : `+${hud.gapToLeaderSeconds.toFixed(1)}s`}
					</span>
				{/if}
			</div>
		</section>

		<div class="flex flex-col items-end gap-2">
			<div class="pointer-events-auto flex items-center gap-2">
				<button
					type="button"
					data-testid="mute-button"
					aria-pressed={hud.muted}
					onclick={(e) => handleButtonClick(e, onToggleMute)}
					class="rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ka-hud-ink)] backdrop-blur-md transition-colors hover:bg-[var(--ka-hud-elevated)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{hud.muted ? 'Muted (M)' : 'Audio On (M)'}
				</button>
				<button
					type="button"
					data-testid="pause-button"
					onclick={(e) => handleButtonClick(e, onTogglePause)}
					class="rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ka-hud-ink)] backdrop-blur-md transition-colors hover:bg-[var(--ka-hud-elevated)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Pause (Esc)
				</button>
			</div>

			<Minimap {track} playerX={hud.playerX} playerZ={hud.playerZ} opponents={hud.opponentDots} />
		</div>
	</div>

	<CountdownOverlay
		countdownActive={hud.countdownActive}
		lightsLit={hud.lightsLit}
		lightsOutActive={hud.lightsOutActive}
		launchRpmNormalized={hud.launchRpmNormalized}
	/>

	<!-- Transient sector / lap split banner -->
	{#if hud.bannerText}
		<div class="flex justify-center">
			<div
				data-testid="timing-banner"
				class="rounded-full border px-4 py-1.5 font-mono text-xs font-bold tracking-wider shadow-lg backdrop-blur-md"
				style={hud.bannerTone === 'best'
					? 'background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);'
					: 'background-color: var(--ka-hud-panel); border-color: var(--ka-hud-border); color: var(--ka-hud-ink);'}
			>
				{hud.bannerText}
			</div>
		</div>
	{/if}

	<!-- Bottom bar: Control hints + Speed/Gear/Surface cluster -->
	<div class="flex items-end justify-between gap-3">
		<footer
			class="hidden rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] px-3 py-2 text-[11px] text-[var(--ka-hud-secondary)] backdrop-blur-md sm:block"
		>
			<span class="font-semibold text-[var(--ka-hud-ink)]">Drive:</span> WASD / Arrows ·
			<span class="font-semibold text-[var(--ka-hud-ink)]">Drift:</span> Space ·
			<span class="font-semibold text-[var(--ka-hud-ink)]">Reset:</span> R ·
			<span class="font-semibold text-[var(--ka-hud-ink)]">Mute:</span> M ·
			<span class="font-semibold text-[var(--ka-hud-ink)]">Pause:</span> Esc
		</footer>

		<aside
			class="ml-auto flex min-w-44 flex-col gap-2 rounded-xl border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] p-3.5 text-[var(--ka-hud-ink)] backdrop-blur-md"
			aria-label="Vehicle Telemetry"
		>
			<div class="flex items-baseline justify-between gap-4">
				<div>
					<span data-testid="speed-value" class="font-mono text-3xl font-bold tabular-nums">
						{hud.speedKmh}
					</span>
					<span class="ml-1 text-xs font-medium text-[var(--ka-hud-secondary)]">KM/H</span>
				</div>
				<span
					data-testid="gear-value"
					class="rounded border border-[var(--ka-warn-border)] bg-[var(--ka-warn-bg)] px-2 py-0.5 font-mono text-sm font-bold text-[var(--ka-warn-ink)]"
				>
					G{hud.gear}
				</span>
			</div>

			<div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ka-hud-track)]">
				<div
					class={`h-full w-full origin-left transition-colors duration-75 ${redlineActive ? 'bg-[#b92b27]' : 'bg-[var(--ka-hud-ink)]'}`}
					style={`transform: scaleX(${hud.rpmNormalized.toFixed(3)})`}
				></div>
			</div>

			<div class="flex items-center justify-between text-[11px] text-[var(--ka-hud-secondary)]">
				<span class="uppercase">Surface</span>
				<span
					data-testid="surface-value"
					class="font-semibold uppercase"
					style={hud.onKerb ? 'color: var(--ka-warn-ink);' : 'color: var(--ka-hud-ink);'}
				>
					{hud.surface.replace('_', ' ')}
				</span>
			</div>
		</aside>
	</div>
</div>
