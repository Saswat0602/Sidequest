<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatLapTime } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type {
		CarSpec,
		HandlingPreset,
		LiveryOption
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import type { SessionMode, TrackRecord } from '#lib/games/kerb-racing/progression/types.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import KeycapBadges from '#lib/platform/ui/KeycapBadges.svelte';

	interface Props {
		track: TrackDefinition;
		car: CarSpec;
		livery: LiveryOption;
		handling: HandlingPreset;
		mode: SessionMode;
		record: TrackRecord;
		muted: boolean;
		onDriveNow: () => void;
		onOpenSelect: () => void;
		onToggleMute: () => void;
	}

	let {
		track,
		car,
		livery,
		handling,
		mode,
		record,
		muted,
		onDriveNow,
		onOpenSelect,
		onToggleMute
	}: Props = $props();
</script>

<div
	data-testid="main-menu"
	class="absolute inset-0 z-10 flex items-center justify-center p-4 sm:justify-start sm:p-10"
>
	<div
		class="w-full max-w-md rounded-xl border border-(--ka-hud-border) bg-(--ka-hud-panel) p-6 text-(--ka-hud-ink) shadow-2xl backdrop-blur-md sm:p-7"
	>
		<div class="flex items-center justify-between gap-2">
			<div class="flex items-center gap-2">
				<span class="h-3 w-1 rounded-xs bg-[#b92b27]"></span>
				<span class="text-xs font-semibold tracking-[0.2em] text-(--ka-hud-secondary) uppercase">
					Sim-Cade Circuit
				</span>
			</div>
			<div class="flex items-center gap-1.5">
				<button
					type="button"
					data-testid="menu-theme-toggle"
					aria-pressed={themeState.mode === 'night'}
					onclick={toggleThemeMode}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-2.5 py-1 text-[11px] font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{themeState.mode === 'night' ? 'Night UI' : 'Day UI'}
				</button>
				<button
					type="button"
					onclick={onToggleMute}
					aria-pressed={muted}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-2.5 py-1 text-[11px] font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					{muted ? 'Audio Off' : 'Audio On'}
				</button>
			</div>
		</div>

		<h1 class="mt-3 text-3xl font-bold tracking-tight text-(--ka-hud-ink) uppercase sm:text-4xl">
			Kerb Racing
		</h1>
		<p class="mt-1 text-xs leading-relaxed text-(--ka-hud-secondary)">
			Attack braking zones, overtake rival grids, and beat par lap times across 4 circuits.
		</p>

		<div class="mt-5 rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) p-4">
			<div
				class="flex items-center justify-between text-[11px] text-(--ka-hud-secondary) uppercase"
			>
				<span>Level {track.levelNumber} · {track.biome}</span>
				<span class="font-semibold text-(--ka-hud-ink)">
					{record.medal.toUpperCase()} MEDAL
				</span>
			</div>
			<div class="mt-1 text-lg font-bold text-(--ka-hud-ink)">{track.name}</div>
			<div class="mt-0.5 text-xs text-(--ka-hud-secondary)">{track.subtitle}</div>

			<div
				class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--ka-hud-border) pt-2.5 text-xs"
			>
				<span class="flex items-center gap-2 text-(--ka-hud-ink)">
					<span
						class="inline-block h-3 w-3 rounded-full border border-(--ka-hud-border)"
						style={`background-color: ${livery.hex}`}
					></span>
					{car.name} · {handling.name}
				</span>
				<span class="font-mono text-(--ka-hud-secondary) tabular-nums">
					PB: {formatLapTime(record.bestLapSeconds)}
				</span>
			</div>
		</div>

		<div class="mt-5 flex flex-col gap-2.5">
			<button
				type="button"
				data-testid="drive-now-btn"
				onclick={onDriveNow}
				class="w-full rounded-lg bg-[#b92b27] px-5 py-3 text-sm font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				{mode === 'race'
					? `Start ${track.gridSize}-Car Race (${track.targetLaps} Laps)`
					: `Time Trial (${track.targetLaps} Laps)`}
			</button>

			<button
				type="button"
				data-testid="open-select-btn"
				onclick={onOpenSelect}
				class="w-full rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-card) px-5 py-2.5 text-sm font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Circuits, Mode &amp; Garage
			</button>

			<a
				href={resolve('/')}
				data-testid="back-to-hub-link"
				class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-elevated) px-5 py-2 text-xs font-medium text-(--ka-hud-secondary) transition-colors hover:text-(--ka-hud-ink) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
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
				<span>Game Library</span>
			</a>
		</div>

		{#if platformPrefs.controlHints}
			<div class="mt-4">
				<KeycapBadges
					compact
					bindings={[
						{ keys: ['WASD'], action: 'Drive' },
						{ keys: ['Space'], action: 'Drift' },
						{ keys: ['R'], action: 'Reset' },
						{ keys: ['P'], action: 'Pause' }
					]}
				/>
			</div>
		{/if}
	</div>
</div>
