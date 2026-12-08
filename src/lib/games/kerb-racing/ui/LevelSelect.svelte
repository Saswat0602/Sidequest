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
	import type {
		MedalTier,
		SessionMode,
		TrackAtmosphereMode,
		TrackRecord
	} from '#lib/games/kerb-racing/progression/types.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import { ClosedSpline } from '#lib/games/kerb-racing/track/spline.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import { themeState } from '#lib/platform/theme.svelte.js';

	interface Props {
		selectedTrackId: string;
		selectedCarId: CarId;
		selectedLiveryId: LiveryId;
		selectedHandling: HandlingPresetId;
		selectedAtmosphere: TrackAtmosphereMode;
		selectedMode: SessionMode;
		records: Readonly<Record<string, TrackRecord>>;
		onSelectTrack: (id: string) => void;
		onSelectCar: (id: CarId) => void;
		onSelectLivery: (id: LiveryId) => void;
		onSelectHandling: (id: HandlingPresetId) => void;
		onSelectAtmosphere: (mode: TrackAtmosphereMode) => void;
		onSelectMode: (mode: SessionMode) => void;
		onLaunch: () => void;
		onBack: () => void;
	}

	let {
		selectedTrackId,
		selectedCarId,
		selectedLiveryId,
		selectedHandling,
		selectedAtmosphere,
		selectedMode,
		records,
		onSelectTrack,
		onSelectCar,
		onSelectLivery,
		onSelectHandling,
		onSelectAtmosphere,
		onSelectMode,
		onLaunch,
		onBack
	}: Props = $props();

	const MODE_OPTIONS: readonly { id: SessionMode; label: string }[] = [
		{ id: 'race', label: 'Grand Prix Grid' },
		{ id: 'time-trial', label: 'Time Trial' }
	];

	const ATMOSPHERE_OPTIONS: readonly { id: TrackAtmosphereMode; label: string }[] = [
		{ id: 'auto', label: 'Circuit' },
		{ id: 'day', label: 'Day' },
		{ id: 'night', label: 'Night' }
	];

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

	function medalBadgeStyle(medal: MedalTier): string {
		if (medal === 'gold') {
			return 'background-color: var(--ka-medal-gold-bg); color: var(--ka-medal-gold-ink); border-color: var(--ka-medal-gold-border);';
		}
		if (medal === 'silver') {
			return 'background-color: var(--ka-medal-silver-bg); color: var(--ka-medal-silver-ink); border-color: var(--ka-medal-silver-border);';
		}
		if (medal === 'bronze') {
			return 'background-color: var(--ka-medal-bronze-bg); color: var(--ka-medal-bronze-ink); border-color: var(--ka-medal-bronze-border);';
		}
		return 'background-color: var(--ka-hud-elevated); color: var(--ka-hud-muted); border-color: var(--ka-hud-border);';
	}

	const inactiveStroke = $derived(themeState.mode === 'night' ? '#8a8a83' : '#72726c');
</script>

<div
	data-testid="level-select"
	class="absolute inset-0 z-10 flex items-center justify-center bg-[var(--ka-hud-scrim)] p-3 backdrop-blur-sm sm:p-6"
>
	<div
		class="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-y-auto rounded-xl border border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] p-5 text-[var(--ka-hud-ink)] shadow-2xl backdrop-blur-md sm:p-6"
	>
		<header
			class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ka-hud-border)] pb-4"
		>
			<div>
				<h2 class="text-xl font-bold tracking-wide text-[var(--ka-hud-ink)] uppercase sm:text-2xl">
					Circuits &amp; Garage
				</h2>
				<p class="text-xs text-[var(--ka-hud-secondary)]">
					Earn at least a Bronze medal on each circuit to unlock the next tier.
				</p>
			</div>
			<div class="flex items-center gap-2.5">
				<button
					type="button"
					data-testid="select-back-btn"
					onclick={onBack}
					class="rounded-lg border border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] px-3.5 py-2 text-xs font-semibold text-[var(--ka-hud-ink)] transition-colors hover:bg-[var(--ka-hud-elevated)] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Back
				</button>
				<button
					type="button"
					data-testid="launch-track-btn"
					onclick={onLaunch}
					class="rounded-lg bg-[#b92b27] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Start Session
				</button>
			</div>
		</header>

		<!-- 4-Level Circuits Grid -->
		<section class="mt-4" aria-label="Circuits">
			<h3 class="text-xs font-semibold tracking-[0.18em] text-[var(--ka-hud-secondary)] uppercase">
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
						class={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
							!unlocked
								? 'cursor-not-allowed border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] opacity-60'
								: active
									? 'border-[#b92b27] bg-[var(--ka-warn-bg)]'
									: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] hover:border-[var(--ka-border-strong)]'
						}`}
					>
						<div>
							<div class="flex items-center justify-between gap-2">
								<span
									class="text-[11px] font-semibold tracking-wider text-[var(--ka-hud-secondary)] uppercase"
								>
									Level {track.levelNumber}
								</span>
								<span
									class="rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase"
									style={medalBadgeStyle(rec.medal)}
								>
									{unlocked ? rec.medal.toUpperCase() : 'LOCKED'}
								</span>
							</div>

							<div class="mt-2 flex items-center justify-between gap-2">
								<div>
									<div class="text-sm font-bold text-[var(--ka-hud-ink)]">{track.name}</div>
									<div class="text-[11px] text-[var(--ka-hud-secondary)]">
										{track.targetLaps} Laps · {track.biome}
									</div>
								</div>
								<svg viewBox="0 0 64 64" class="h-12 w-12 shrink-0" aria-hidden="true">
									<path
										d={silhouettes.get(track.id) ?? ''}
										fill="none"
										stroke={active ? '#b92b27' : inactiveStroke}
										stroke-width="3.5"
										stroke-linejoin="round"
									/>
								</svg>
							</div>
						</div>

						<div class="mt-3 border-t border-[var(--ka-hud-border)] pt-2 text-[11px]">
							{#if unlocked}
								<div class="flex justify-between text-[var(--ka-hud-ink)]">
									<span>Best Lap</span>
									<span class="font-mono font-semibold tabular-nums">
										{formatLapTime(rec.bestLapSeconds)}
									</span>
								</div>
								<div class="mt-0.5 text-[10px] text-[var(--ka-hud-muted)]">
									Gold {track.parTimes.gold}s · Silver {track.parTimes.silver}s · Bronze {track
										.parTimes.bronze}s
								</div>
							{:else}
								<div style="color: var(--ka-medal-gold-ink);">{track.unlockHint}</div>
							{/if}
						</div>
					</button>
				{/each}
			</div>
		</section>

		<!-- Garage: Cars, Liveries, Handling & 3D Lighting -->
		<section class="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3" aria-label="Garage">
			<div class="lg:col-span-2">
				<h3
					class="text-xs font-semibold tracking-[0.18em] text-[var(--ka-hud-secondary)] uppercase"
				>
					Car Class
				</h3>
				<div class="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
					{#each CAR_SPECS as car (car.id)}
						{@const active = selectedCarId === car.id}
						<button
							type="button"
							data-testid={`car-card-${car.id}`}
							aria-pressed={active}
							onclick={() => onSelectCar(car.id)}
							class={`rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
								active
									? 'border-[#b92b27] bg-[var(--ka-warn-bg)]'
									: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] hover:border-[var(--ka-border-strong)]'
							}`}
						>
							<div class="flex items-center justify-between gap-2">
								<span class="text-sm font-bold text-[var(--ka-hud-ink)]">{car.name}</span>
								<span
									class="rounded border border-[var(--ka-hud-border)] bg-[var(--ka-hud-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ka-hud-secondary)]"
								>
									{car.drivetrain}
								</span>
							</div>
							<p class="mt-1 text-[11px] text-[var(--ka-hud-secondary)]">{car.tagline}</p>

							<div class="mt-2.5 space-y-1.5 text-[10px] text-[var(--ka-hud-secondary)]">
								<div class="flex items-center gap-2">
									<span class="w-14 text-[var(--ka-hud-muted)] uppercase">Speed</span>
									<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--ka-hud-track)]">
										<div
											class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-[var(--ka-hud-ink)]'}`}
											style={`width: ${car.stats.speed}%`}
										></div>
									</div>
								</div>
								<div class="flex items-center gap-2">
									<span class="w-14 text-[var(--ka-hud-muted)] uppercase">Grip</span>
									<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--ka-hud-track)]">
										<div
											class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-[var(--ka-hud-ink)]'}`}
											style={`width: ${car.stats.handling}%`}
										></div>
									</div>
								</div>
								<div class="flex items-center gap-2">
									<span class="w-14 text-[var(--ka-hud-muted)] uppercase">Drift</span>
									<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--ka-hud-track)]">
										<div
											class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-[var(--ka-hud-ink)]'}`}
											style={`width: ${car.stats.drift}%`}
										></div>
									</div>
								</div>
							</div>
						</button>
					{/each}
				</div>
			</div>

			<div class="flex flex-col justify-between gap-4">
				<div>
					<h3
						class="text-xs font-semibold tracking-[0.18em] text-[var(--ka-hud-secondary)] uppercase"
					>
						Livery
					</h3>
					<div class="mt-2 flex flex-wrap gap-2">
						{#each LIVERIES as livery (livery.id)}
							{@const active = selectedLiveryId === livery.id}
							<button
								type="button"
								data-testid={`livery-${livery.id}`}
								aria-label={livery.name}
								aria-pressed={active}
								onclick={() => onSelectLivery(livery.id)}
								class={`h-8 w-8 rounded-full border-2 transition focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
									active
										? 'scale-110 border-[var(--ka-hud-ink)] shadow-md'
										: 'border-[var(--ka-hud-border)] hover:scale-105'
								}`}
								style={`background-color: ${livery.hex}`}
							></button>
						{/each}
					</div>
				</div>

				<div>
					<h3
						class="text-xs font-semibold tracking-[0.18em] text-[var(--ka-hud-secondary)] uppercase"
					>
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
								class={`rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
									active
										? 'border-[#b92b27] bg-[var(--ka-warn-bg)] text-[var(--ka-warn-ink)]'
										: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] text-[var(--ka-hud-ink)] hover:border-[var(--ka-border-strong)]'
								}`}
							>
								{preset.name}
							</button>
						{/each}
					</div>
				</div>

				<div>
					<h3
						class="text-xs font-semibold tracking-[0.18em] text-[var(--ka-hud-secondary)] uppercase"
					>
						Session Format
					</h3>
					<div class="mt-2 grid grid-cols-2 gap-2">
						{#each MODE_OPTIONS as opt (opt.id)}
							{@const active = selectedMode === opt.id}
							<button
								type="button"
								data-testid={`mode-${opt.id}`}
								aria-pressed={active}
								onclick={() => onSelectMode(opt.id)}
								class={`rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
									active
										? 'border-[#b92b27] bg-[var(--ka-warn-bg)] text-[var(--ka-warn-ink)]'
										: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] text-[var(--ka-hud-ink)] hover:border-[var(--ka-border-strong)]'
								}`}
							>
								{opt.label}
							</button>
						{/each}
					</div>
				</div>

				<div>
					<h3
						class="text-xs font-semibold tracking-[0.18em] text-[var(--ka-hud-secondary)] uppercase"
					>
						Track Time of Day
					</h3>
					<div class="mt-2 grid grid-cols-3 gap-2">
						{#each ATMOSPHERE_OPTIONS as opt (opt.id)}
							{@const active = selectedAtmosphere === opt.id}
							<button
								type="button"
								data-testid={`atmosphere-${opt.id}`}
								aria-pressed={active}
								onclick={() => onSelectAtmosphere(opt.id)}
								class={`rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
									active
										? 'border-[#b92b27] bg-[var(--ka-warn-bg)] text-[var(--ka-warn-ink)]'
										: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-card)] text-[var(--ka-hud-ink)] hover:border-[var(--ka-border-strong)]'
								}`}
							>
								{opt.label}
							</button>
						{/each}
					</div>
				</div>
			</div>
		</section>
	</div>
</div>
