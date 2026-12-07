<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatLapTime } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type {
		CarSpec,
		HandlingPreset,
		LiveryOption
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import type { TrackRecord } from '#lib/games/kerb-racing/progression/types.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

	interface Props {
		track: TrackDefinition;
		car: CarSpec;
		livery: LiveryOption;
		handling: HandlingPreset;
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
		class="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950/80 p-6 text-slate-100 shadow-2xl backdrop-blur-xl sm:p-7"
	>
		<div class="flex items-center justify-between">
			<div class="flex items-center gap-2.5">
				<span class="h-3 w-3 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.9)]"></span>
				<span class="text-xs font-bold tracking-[0.25em] text-red-400 uppercase">
					Sim-Cade Circuit
				</span>
			</div>
			<button
				type="button"
				onclick={onToggleMute}
				aria-pressed={muted}
				class="rounded-lg border border-white/15 bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
			>
				{muted ? 'Audio Off' : 'Audio On'}
			</button>
		</div>

		<h1 class="mt-3 text-3xl font-black tracking-tight text-white uppercase sm:text-4xl">
			Kerb Racing
		</h1>
		<p class="mt-1 text-xs text-slate-300">
			Attack braking zones, clip apex kerbs, and beat par lap times across 4 circuits.
		</p>

		<div class="mt-5 rounded-xl border border-white/10 bg-slate-900/75 p-4">
			<div class="flex items-center justify-between text-[11px] text-slate-400 uppercase">
				<span>Level {track.levelNumber} · {track.biome}</span>
				<span class="font-semibold text-amber-300">{record.medal.toUpperCase()} MEDAL</span>
			</div>
			<div class="mt-1 text-lg font-bold text-white">{track.name}</div>
			<div class="mt-0.5 text-xs text-slate-400">{track.subtitle}</div>

			<div
				class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs"
			>
				<span class="flex items-center gap-2 text-slate-200">
					<span
						class="inline-block h-3 w-3 rounded-full border border-white/40"
						style={`background-color: ${livery.hex}`}
					></span>
					{car.name} · {handling.name}
				</span>
				<span class="font-mono text-slate-300 tabular-nums">
					PB: {formatLapTime(record.bestLapSeconds)}
				</span>
			</div>
		</div>

		<div class="mt-5 flex flex-col gap-2.5">
			<button
				type="button"
				data-testid="drive-now-btn"
				onclick={onDriveNow}
				class="w-full rounded-xl bg-red-600 px-5 py-3 text-sm font-bold tracking-wider text-white uppercase shadow-lg shadow-red-600/25 transition hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
			>
				Drive Now ({track.targetLaps} Laps)
			</button>

			<button
				type="button"
				data-testid="open-select-btn"
				onclick={onOpenSelect}
				class="w-full rounded-xl border border-white/15 bg-slate-900/90 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
			>
				Circuits & Garage
			</button>

			<a
				href={resolve('/')}
				data-testid="back-to-hub-link"
				class="block w-full rounded-xl border border-white/10 bg-slate-900/45 px-5 py-2 text-center text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
			>
				← All Games Hub
			</a>
		</div>

		<div class="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
			<span><strong class="text-slate-200">WASD/Arrows</strong> Drive</span>
			<span><strong class="text-slate-200">Space</strong> Drift</span>
			<span><strong class="text-slate-200">R</strong> Reset</span>
			<span><strong class="text-slate-200">Esc</strong> Pause</span>
		</div>
	</div>
</div>
