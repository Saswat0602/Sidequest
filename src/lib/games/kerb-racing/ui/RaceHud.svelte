<script lang="ts">
	import { onMount } from 'svelte';
	import {
		formatDelta,
		formatLapTime,
		type HudState
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type { TransmissionMode } from '#lib/games/kerb-racing/progression/types.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import CountdownOverlay from '#lib/games/kerb-racing/ui/CountdownOverlay.svelte';
	import Minimap from '#lib/games/kerb-racing/ui/Minimap.svelte';
	import TouchControls from '#lib/games/kerb-racing/ui/TouchControls.svelte';
	import {
		observeTouchPointerPresence,
		touchPointerState
	} from '#lib/platform/input/touch-presence.svelte.js';
	import type { TouchInputOverride } from '#lib/platform/input/types.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';

	interface Props {
		track: TrackDefinition;
		hud: HudState;
		transmission?: TransmissionMode;
		onTogglePause: () => void;
		onToggleMute: () => void;
		onCycleCamera: () => void;
		onTouchChange: (touch: TouchInputOverride | null) => void;
		onTouchReset?: () => void;
		onTouchShiftUp?: () => void;
		onTouchShiftDown?: () => void;
		onTouchRewindChange?: (held: boolean) => void;
	}

	let {
		track,
		hud,
		transmission = 'auto',
		onTogglePause,
		onToggleMute,
		onCycleCamera,
		onTouchChange,
		onTouchReset,
		onTouchShiftUp,
		onTouchShiftDown,
		onTouchRewindChange
	}: Props = $props();

	let manualTouchOverride = $state<boolean | null>(null);
	const touchControlsEnabled = $derived(
		manualTouchOverride !== null
			? manualTouchOverride
			: platformPrefs.touchControls === 'always'
				? true
				: platformPrefs.touchControls === 'off'
					? false
					: touchPointerState.detected
	);

	onMount(() => observeTouchPointerPresence());

	const formattedCurrent = $derived(formatLapTime(hud.currentLapTime));
	const formattedBest = $derived(formatLapTime(hud.bestLapTime));
	const formattedDelta = $derived(formatDelta(hud.liveDelta));
	const deltaAhead = $derived((hud.liveDelta ?? 0) <= 0);
	const redlineActive = $derived(hud.rpmNormalized >= 0.84);
	const tyreHeatPct = $derived(Math.round(Math.max(0, Math.min(1, hud.tyreHeat)) * 100));
	const tyreHeatTone = $derived(
		hud.tyreHeat >= 0.8 ? '#b92b27' : hud.tyreHeat >= 0.55 ? '#d97706' : '#2d7a5e'
	);
	const steerOffsetPct = $derived(
		Math.max(-1, Math.min(1, hud.steer / Math.max(0.05, hud.maxSteer))) * 42
	);
	const gearLabel = $derived(hud.gear < 0 ? 'R' : `G${hud.gear}`);
	const cameraLabel = $derived(
		hud.cameraMode === 'chase' ? 'Chase' : hud.cameraMode === 'hood' ? 'Hood' : 'High'
	);

	function displayedSectorSplit(index: 0 | 1 | 2): number | null {
		const active = hud.currentSectorSplits[index];
		if (active !== null) return active;
		return hud.currentSector === 1 ? hud.lastSectorSplits[index] : null;
	}

	function sectorStyle(index: 0 | 1 | 2): string {
		const val = displayedSectorSplit(index);
		const best = hud.bestSectorSplits[index];
		if (val === null) {
			return 'border-color: var(--ka-hud-border); color: var(--ka-hud-muted);';
		}
		if (best !== null && val <= best + 0.001) {
			return 'background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);';
		}
		return 'background-color: var(--ka-warn-bg); border-color: var(--ka-warn-border); color: var(--ka-warn-ink);';
	}

	function handleButtonClick(e: MouseEvent, callback: () => void): void {
		(e.currentTarget as HTMLButtonElement).blur();
		callback();
	}
</script>

<div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4">
	<!-- Top bar: Timing card + Controls & Minimap -->
	<div class="flex items-start justify-between gap-2 sm:gap-3">
		<section
			class="flex flex-col gap-1 rounded-xl border border-(--ka-hud-border) bg-(--ka-hud-panel) px-3 py-2 text-(--ka-hud-ink) backdrop-blur-md sm:gap-1.5 sm:px-3.5 sm:py-2.5"
			aria-label="Lap Timing"
		>
			<div class="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
				<span class="h-2.5 w-1 rounded-xs bg-[#b92b27]"></span>
				<span
					class="text-[10px] font-semibold tracking-[0.14em] text-(--ka-hud-secondary) uppercase sm:text-[11px]"
				>
					{track.name}
				</span>
				<span
					data-testid="lap-counter"
					class="rounded bg-(--ka-hud-elevated) px-1.5 py-0.5 font-mono text-[10px] font-bold text-(--ka-hud-ink) sm:text-[11px]"
				>
					LAP {hud.lap}/{hud.targetLaps}
				</span>
				{#if hud.mode === 'race' && hud.gridCount > 1}
					<span
						data-testid="race-position"
						class="rounded bg-[#b92b27] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white sm:text-[11px]"
					>
						P{hud.position}/{hud.gridCount}
					</span>
				{/if}
				<span class="font-mono text-[10px] text-(--ka-hud-secondary) sm:text-[11px]">
					S{hud.currentSector}/3
				</span>
			</div>

			<div class="flex items-baseline gap-2.5 sm:gap-3">
				<span
					data-testid="lap-timer"
					class="font-mono text-lg font-bold tracking-tight text-(--ka-hud-ink) tabular-nums sm:text-2xl"
				>
					{formattedCurrent}
				</span>
				{#if formattedDelta}
					<span
						data-testid="lap-delta"
						class="rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums sm:text-xs"
						style={deltaAhead
							? 'background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);'
							: 'background-color: var(--ka-warn-bg); border-color: var(--ka-warn-border); color: var(--ka-warn-ink);'}
					>
						{formattedDelta}
					</span>
				{/if}
			</div>

			<div
				class="flex items-center justify-between gap-2 text-[10px] text-(--ka-hud-secondary) sm:text-[11px]"
			>
				<div class="flex items-center gap-1.5 sm:gap-2">
					<span class="uppercase">Best</span>
					<span
						data-testid="best-lap"
						class="font-mono font-semibold text-(--ka-hud-ink) tabular-nums"
					>
						{formattedBest}
					</span>
				</div>
				{#if hud.wrongWay}
					<span
						data-testid="wrong-way-badge"
						class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
						style="background-color: var(--ka-warn-bg); border-color: #b92b27; color: #b92b27;"
					>
						Wrong Way
					</span>
				{:else if hud.rewinding}
					<span
						data-testid="rewind-indicator"
						class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
						style="background-color: var(--ka-warn-bg); border-color: var(--ka-warn-border); color: var(--ka-warn-ink);"
					>
						Rewinding
					</span>
				{:else if hud.lapInvalidated && hud.mode === 'time-trial'}
					<span
						data-testid="lap-invalid-badge"
						class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
						style="background-color: var(--ka-warn-bg); border-color: var(--ka-warn-border); color: var(--ka-warn-ink);"
					>
						Lap Invalid
					</span>
				{:else if hud.slipstreaming}
					<span
						data-testid="slipstream-badge"
						class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
						style="background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);"
					>
						Slipstream
					</span>
				{:else if hud.mode === 'time-trial' && hud.ghostActive}
					<span
						data-testid="ghost-badge"
						class="rounded border border-(--ka-hud-border) bg-(--ka-hud-elevated) px-1.5 py-0.5 font-mono text-[10px] font-semibold text-(--ka-hud-ink) uppercase"
					>
						Ghost
					</span>
				{:else if hud.mode === 'race' && hud.gridCount > 1}
					<span class="font-mono text-[10px] tabular-nums">
						{hud.position === 1 ? 'LEADER' : `+${hud.gapToLeaderSeconds.toFixed(1)}s`}
					</span>
				{/if}
			</div>

			<div
				data-testid="sector-splits"
				class="flex items-center gap-1 border-t border-(--ka-hud-border) pt-1 font-mono text-[9px] tabular-nums sm:text-[10px]"
			>
				{#each [0, 1, 2] as idx (idx)}
					{@const sIdx = idx as 0 | 1 | 2}
					{@const val = displayedSectorSplit(sIdx)}
					<span class="rounded border px-1.5 py-0.25" style={sectorStyle(sIdx)}>
						S{idx + 1}
						{val !== null ? `${val.toFixed(2)}s` : '--'}
					</span>
				{/each}
			</div>
		</section>

		<div class="flex flex-col items-end gap-2">
			<div class="pointer-events-auto flex flex-wrap justify-end gap-1.5 sm:gap-2">
				<button
					type="button"
					data-testid="camera-mode-btn"
					onclick={(e) => handleButtonClick(e, onCycleCamera)}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2 py-1 text-[11px] font-semibold text-(--ka-hud-ink) backdrop-blur-md transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none sm:px-2.5 sm:py-1.5 sm:text-xs"
				>
					Cam: {cameraLabel}
				</button>
				<button
					type="button"
					data-testid="touch-toggle-btn"
					aria-pressed={touchControlsEnabled}
					onclick={(e) =>
						handleButtonClick(e, () => {
							manualTouchOverride = !touchControlsEnabled;
						})}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2 py-1 text-[11px] font-semibold text-(--ka-hud-ink) backdrop-blur-md transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none sm:px-2.5 sm:py-1.5 sm:text-xs"
				>
					Touch
				</button>
				<button
					type="button"
					data-testid="mute-button"
					aria-pressed={hud.muted}
					onclick={(e) => handleButtonClick(e, onToggleMute)}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2 py-1 text-[11px] font-semibold text-(--ka-hud-ink) backdrop-blur-md transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none sm:px-2.5 sm:py-1.5 sm:text-xs"
				>
					{hud.muted ? 'Muted (M)' : 'Audio On (M)'}
				</button>
				<button
					type="button"
					data-testid="pause-button"
					onclick={(e) => handleButtonClick(e, onTogglePause)}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2 py-1 text-[11px] font-semibold text-(--ka-hud-ink) backdrop-blur-md transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none sm:px-2.5 sm:py-1.5 sm:text-xs"
				>
					Pause (P)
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

	{#if hud.dnfCountdownSeconds !== null}
		<div class="flex justify-center">
			<div
				data-testid="dnf-countdown"
				role="status"
				aria-live="polite"
				class="rounded-full border px-4 py-1.5 font-mono text-xs font-bold tracking-wider uppercase shadow-lg backdrop-blur-md"
				style="background-color: var(--ka-warn-bg); border-color: var(--ka-warn-border); color: var(--ka-warn-ink);"
			>
				Checkered Flag · Finish in {Math.ceil(hud.dnfCountdownSeconds)}s
			</div>
		</div>
	{/if}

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

	<!-- Bottom bar: Control hints + Speed/Gear cluster + optional Touch Controls -->
	<div class="flex flex-col gap-2">
		<div class="flex items-end justify-between gap-3">
			<footer
				class="hidden rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-3 py-2 text-[11px] text-(--ka-hud-secondary) backdrop-blur-md sm:block"
			>
				<span class="font-semibold text-(--ka-hud-ink)">Drive:</span> WASD / Arrows ·
				{#if transmission === 'manual'}
					<span class="font-semibold text-(--ka-hud-ink)">Shift:</span> Q/E ·
				{/if}
				<span class="font-semibold text-(--ka-hud-ink)">Drift:</span> Space ·
				<span class="font-semibold text-(--ka-hud-ink)">Cam:</span> C ·
				{#if hud.mode === 'time-trial'}
					<span class="font-semibold text-(--ka-hud-ink)">Rewind:</span> Backspace ·
				{/if}
				<span class="font-semibold text-(--ka-hud-ink)">Reset:</span> R ·
				<span class="font-semibold text-(--ka-hud-ink)">Pause:</span> P
			</footer>

			<aside
				class="ml-auto flex min-w-40 flex-col gap-1.5 rounded-xl border border-(--ka-hud-border) bg-(--ka-hud-panel) p-3 text-(--ka-hud-ink) backdrop-blur-md sm:min-w-44 sm:gap-2 sm:p-3.5"
				aria-label="Vehicle Telemetry"
			>
				<div class="flex items-baseline justify-between gap-4">
					<div>
						<span
							data-testid="speed-value"
							class="font-mono text-2xl font-bold tabular-nums sm:text-3xl"
						>
							{hud.speedKmh}
						</span>
						<span class="ml-1 text-[11px] font-medium text-(--ka-hud-secondary) sm:text-xs">
							KM/H
						</span>
					</div>
					<div class="flex items-center gap-1.5">
						{#if hud.drsActive}
							<span
								data-testid="drs-badge"
								class="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
								style="background-color: var(--ka-sage-bg); border-color: var(--ka-sage-border); color: var(--ka-sage-ink);"
							>
								DRS
							</span>
						{/if}
						<span
							data-testid="shift-light"
							aria-label={hud.shiftLight ? 'Shift up now' : 'Optimal gear'}
							class={`h-2.5 w-2.5 rounded-full border transition-colors ${
								hud.shiftLight
									? 'border-[#b92b27] bg-[#b92b27]'
									: 'border-(--ka-hud-border) bg-(--ka-hud-elevated)'
							}`}
						></span>
						<span
							data-testid="gear-value"
							class="rounded border border-(--ka-warn-border) bg-(--ka-warn-bg) px-2 py-0.5 font-mono text-xs font-bold text-(--ka-warn-ink) sm:text-sm"
						>
							{gearLabel}
						</span>
					</div>
				</div>

				<div class="h-1.5 w-full overflow-hidden rounded-full bg-(--ka-hud-track)">
					<div
						class={`h-full w-full origin-left transition-colors duration-75 ${redlineActive ? 'bg-[#b92b27]' : 'bg-(--ka-hud-ink)'}`}
						style={`transform: scaleX(${hud.rpmNormalized.toFixed(3)})`}
					></div>
				</div>

				<div
					data-testid="input-bars"
					class="grid grid-cols-3 gap-1.5 text-[9px] text-(--ka-hud-muted)"
				>
					<div class="flex flex-col gap-0.5">
						<div class="flex justify-between uppercase"><span>THR</span></div>
						<div class="h-1 overflow-hidden rounded-full bg-(--ka-hud-track)">
							<div
								class="h-full origin-left bg-[#2d7a5e]"
								style={`transform: scaleX(${hud.throttle.toFixed(2)})`}
							></div>
						</div>
					</div>
					<div class="flex flex-col gap-0.5">
						<div class="flex justify-between uppercase"><span>BRK</span></div>
						<div class="h-1 overflow-hidden rounded-full bg-(--ka-hud-track)">
							<div
								class="h-full origin-left bg-[#b92b27]"
								style={`transform: scaleX(${hud.brake.toFixed(2)})`}
							></div>
						</div>
					</div>
					<div class="flex flex-col gap-0.5">
						<div class="flex justify-between uppercase"><span>STR</span></div>
						<div class="relative h-1 rounded-full bg-(--ka-hud-track)">
							<div
								class="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-(--ka-hud-ink)"
								style={`left: ${(50 + steerOffsetPct).toFixed(1)}%;`}
							></div>
						</div>
					</div>
				</div>

				<div
					data-testid="tyre-heat"
					class="flex items-center gap-2 text-[9px] text-(--ka-hud-secondary)"
				>
					<span class="uppercase">Tyres</span>
					<div class="h-1 flex-1 overflow-hidden rounded-full bg-(--ka-hud-track)">
						<div
							class="h-full w-full origin-left transition-colors will-change-transform"
							style={`transform: scaleX(${tyreHeatPct / 100}); background-color: ${tyreHeatTone};`}
						></div>
					</div>
					<span class="font-mono tabular-nums">{tyreHeatPct}%</span>
				</div>

				<div
					class="flex items-center justify-between text-[10px] text-(--ka-hud-secondary) sm:text-[11px]"
				>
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

		{#if touchControlsEnabled}
			<TouchControls
				{transmission}
				mode={hud.mode}
				{onTouchChange}
				onReset={onTouchReset}
				onShiftUp={onTouchShiftUp}
				onShiftDown={onTouchShiftDown}
				onRewindChange={onTouchRewindChange}
			/>
		{/if}
	</div>
</div>
