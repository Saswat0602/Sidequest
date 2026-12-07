<script lang="ts">
	import { formatLapTime } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import {
		CAR_SPECS,
		HANDLING_PRESETS,
		LIVERIES,
		type CarId,
		type HandlingPresetId,
		type LiveryId
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import { isTrackUnlocked } from '#lib/games/kerb-racing/progression/career.js';
	import type { MedalTier, TrackRecord } from '#lib/games/kerb-racing/progression/types.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import { ClosedSpline } from '#lib/games/kerb-racing/track/spline.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

	interface Props {
		selectedTrackId: string;
		selectedCarId: CarId;
		selectedLiveryId: LiveryId;
		selectedHandling: HandlingPresetId;
		records: Readonly<Record<string, TrackRecord>>;
		onSelectTrack: (id: string) => void;
		onSelectCar: (id: CarId) => void;
		onSelectLivery: (id: LiveryId) => void;
		onSelectHandling: (id: HandlingPresetId) => void;
		onLaunch: () => void;
		onBack: () => void;
	}

	let {
		selectedTrackId,
		selectedCarId,
		selectedLiveryId,
		selectedHandling,
		records,
		onSelectTrack,
		onSelectCar,
		onSelectLivery,
		onSelectHandling,
		onLaunch,
		onBack
	}: Props = $props();

	function buildTrackSilhouette(track: TrackDefinition): string {
		const spline = new ClosedSpline(track.controlPoints);
		const pts: Array<{ x: number; z: number }> = [];
		let minX = Infinity;
		let maxX = -Infinity;
		let minZ = Infinity;
		let maxZ = -Infinity;
		for (let i = 0; i < 64; i += 1) {
			const s = spline.sampleAt(i / 64);
			pts.push({ x: s.position.x, z: s.position.z });
			minX = Math.min(minX, s.position.x);
			maxX = Math.max(maxX, s.position.x);
			minZ = Math.min(minZ, s.position.z);
			maxZ = Math.max(maxZ, s.position.z);
		}
		const span = Math.max(maxX - minX, maxZ - minZ, 1);
		const scale = 48 / span;
		const ox = (64 - (maxX - minX) * scale) / 2 - minX * scale;
		const oy = (64 - (maxZ - minZ) * scale) / 2 - minZ * scale;
		return `M ${pts
			.map((p) => `${(p.x * scale + ox).toFixed(1)},${(p.z * scale + oy).toFixed(1)}`)
			.join(' L ')} Z`;
	}

	const silhouettes = $derived(new Map(TRACK_CATALOG.map((t) => [t.id, buildTrackSilhouette(t)])));

	function medalBadgeClasses(medal: MedalTier): string {
		if (medal === 'gold') return 'bg-amber-400/20 text-amber-300 border-amber-400/40';
		if (medal === 'silver') return 'bg-slate-300/20 text-slate-200 border-slate-300/40';
		if (medal === 'bronze') return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
		return 'bg-slate-800/70 text-slate-400 border-white/10';
	}
</script>

<div
	data-testid="level-select"
	class="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6"
>
	<div
		class="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/90 p-5 text-slate-100 shadow-2xl backdrop-blur-xl sm:p-6"
	>
		<header class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
			<div>
				<h2 class="text-xl font-black tracking-wide text-white uppercase sm:text-2xl">
					Circuits & Garage
				</h2>
				<p class="text-xs text-slate-400">
					Earn at least a Bronze medal on each circuit to unlock the next tier.
				</p>
			</div>
			<div class="flex items-center gap-2.5">
				<button
					type="button"
					data-testid="select-back-btn"
					onclick={onBack}
					class="rounded-lg border border-white/15 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
				>
					Back
				</button>
				<button
					type="button"
					data-testid="launch-track-btn"
					onclick={onLaunch}
					class="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold tracking-wider text-white uppercase transition hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
				>
					Start Session
				</button>
			</div>
		</header>

		<!-- 4-Level Circuits Grid -->
		<section class="mt-4" aria-label="Circuits">
			<h3 class="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase">
				4-Level Career Circuits
			</h3>
			<div class="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{#each TRACK_CATALOG as track (track.id)}
					{@const unlocked = isTrackUnlocked(track, TRACK_CATALOG, records)}
					{@const rec = records[track.id] ?? {
						bestLapSeconds: null,
						medal: 'none',
						completedLaps: 0
					}}
					{@const active = selectedTrackId === track.id}
					<button
						type="button"
						data-testid={`track-card-${track.id}`}
						disabled={!unlocked}
						aria-pressed={active}
						onclick={() => onSelectTrack(track.id)}
						class={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none ${
							!unlocked
								? 'cursor-not-allowed border-white/10 bg-slate-900/40 opacity-60'
								: active
									? 'border-red-500 bg-red-950/35 shadow-lg shadow-red-600/10'
									: 'border-white/10 bg-slate-900/75 hover:border-white/30'
						}`}
					>
						<div>
							<div class="flex items-center justify-between gap-2">
								<span class="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
									Level {track.levelNumber}
								</span>
								<span
									class={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${medalBadgeClasses(rec.medal)}`}
								>
									{unlocked ? rec.medal.toUpperCase() : 'LOCKED'}
								</span>
							</div>

							<div class="mt-2 flex items-center justify-between gap-2">
								<div>
									<div class="text-sm font-bold text-white">{track.name}</div>
									<div class="text-[11px] text-slate-400">
										{track.targetLaps} Laps · {track.biome}
									</div>
								</div>
								<svg viewBox="0 0 64 64" class="h-12 w-12 shrink-0" aria-hidden="true">
									<path
										d={silhouettes.get(track.id) ?? ''}
										fill="none"
										stroke={active ? '#ef4444' : '#cbd5e1'}
										stroke-width="3.5"
										stroke-linejoin="round"
									/>
								</svg>
							</div>
						</div>

						<div class="mt-3 border-t border-white/10 pt-2 text-[11px]">
							{#if unlocked}
								<div class="flex justify-between text-slate-300">
									<span>Best Lap</span>
									<span class="font-mono font-semibold tabular-nums">
										{formatLapTime(rec.bestLapSeconds)}
									</span>
								</div>
								<div class="mt-0.5 text-[10px] text-slate-400">
									Gold {track.parTimes.gold}s · Silver {track.parTimes.silver}s · Bronze {track
										.parTimes.bronze}s
								</div>
							{:else}
								<div class="text-amber-300/90">{track.unlockHint}</div>
							{/if}
						</div>
					</button>
				{/each}
			</div>
		</section>

		<!-- Garage: Cars, Liveries & Handling -->
		<section class="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3" aria-label="Garage">
			<div class="lg:col-span-2">
				<h3 class="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase">Car Class</h3>
				<div class="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
					{#each CAR_SPECS as car (car.id)}
						{@const active = selectedCarId === car.id}
						<button
							type="button"
							data-testid={`car-card-${car.id}`}
							aria-pressed={active}
							onclick={() => onSelectCar(car.id)}
							class={`rounded-xl border p-3 text-left transition focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none ${
								active
									? 'border-red-500 bg-red-950/30'
									: 'border-white/10 bg-slate-900/75 hover:border-white/30'
							}`}
						>
							<div class="flex items-center justify-between gap-2">
								<span class="text-sm font-bold text-white">{car.name}</span>
								<span
									class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300"
								>
									{car.drivetrain}
								</span>
							</div>
							<p class="mt-1 text-[11px] text-slate-400">{car.tagline}</p>

							<div class="mt-2.5 space-y-1.5 text-[10px] text-slate-300">
								<div class="flex items-center gap-2">
									<span class="w-14 text-slate-400 uppercase">Speed</span>
									<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
										<div class="h-full bg-sky-400" style={`width: ${car.stats.speed}%`}></div>
									</div>
								</div>
								<div class="flex items-center gap-2">
									<span class="w-14 text-slate-400 uppercase">Grip</span>
									<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
										<div
											class="h-full bg-emerald-400"
											style={`width: ${car.stats.handling}%`}
										></div>
									</div>
								</div>
								<div class="flex items-center gap-2">
									<span class="w-14 text-slate-400 uppercase">Drift</span>
									<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
										<div class="h-full bg-amber-400" style={`width: ${car.stats.drift}%`}></div>
									</div>
								</div>
							</div>
						</button>
					{/each}
				</div>
			</div>

			<div class="flex flex-col justify-between gap-4">
				<div>
					<h3 class="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase">Livery</h3>
					<div class="mt-2 flex flex-wrap gap-2">
						{#each LIVERIES as livery (livery.id)}
							{@const active = selectedLiveryId === livery.id}
							<button
								type="button"
								data-testid={`livery-${livery.id}`}
								aria-label={livery.name}
								aria-pressed={active}
								onclick={() => onSelectLivery(livery.id)}
								class={`h-8 w-8 rounded-full border-2 transition focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none ${
									active ? 'scale-110 border-white shadow-lg' : 'border-white/25 hover:scale-105'
								}`}
								style={`background-color: ${livery.hex}`}
							></button>
						{/each}
					</div>
				</div>

				<div>
					<h3 class="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase">
						Handling Assist
					</h3>
					<div class="mt-2 grid grid-cols-3 gap-2">
						{#each HANDLING_PRESETS as preset (preset.id)}
							{@const active = selectedHandling === preset.id}
							<button
								type="button"
								data-testid={`handling-${preset.id}`}
								aria-pressed={active}
								onclick={() => onSelectHandling(preset.id)}
								class={`rounded-lg border px-2 py-2 text-center text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none ${
									active
										? 'border-red-500 bg-red-600/25 text-white'
										: 'border-white/10 bg-slate-900/75 text-slate-300 hover:border-white/30'
								}`}
							>
								{preset.name}
							</button>
						{/each}
					</div>
				</div>
			</div>
		</section>
	</div>
</div>
