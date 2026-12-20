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
	import {
		MAX_GRID_RIVALS,
		RACE_LAP_OPTIONS,
		type AiDifficultyId,
		type MedalTier,
		type RaceConfig,
		type RaceLapOption,
		type SessionMode,
		type TrackAtmosphereMode,
		type TrackRecord,
		type TransmissionMode
	} from '#lib/games/kerb-racing/progression/types.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import { ClosedSpline } from '#lib/games/kerb-racing/track/spline.js';
	import type { TrackDefinition, TrackDirection } from '#lib/games/kerb-racing/track/types.js';
	import { themeState } from '#lib/platform/theme.svelte.js';

	interface Props {
		selectedTrackId: string;
		selectedCarId: CarId;
		selectedLiveryId: LiveryId;
		selectedHandling: HandlingPresetId;
		selectedAtmosphere: TrackAtmosphereMode;
		selectedMode: SessionMode;
		raceConfig: RaceConfig;
		records: Readonly<Record<string, TrackRecord>>;
		onSelectTrack: (id: string) => void;
		onSelectCar: (id: CarId) => void;
		onSelectLivery: (id: LiveryId) => void;
		onSelectHandling: (id: HandlingPresetId) => void;
		onSelectAtmosphere: (mode: TrackAtmosphereMode) => void;
		onSelectMode: (mode: SessionMode) => void;
		onSelectDirection: (dir: TrackDirection) => void;
		onSelectLaps: (laps: RaceLapOption) => void;
		onSelectAiDifficulty: (diff: AiDifficultyId) => void;
		onSelectGridRivals: (count: number) => void;
		onSelectTransmission: (mode: TransmissionMode) => void;
		onToggleRacingLine: () => void;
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
		raceConfig,
		records,
		onSelectTrack,
		onSelectCar,
		onSelectLivery,
		onSelectHandling,
		onSelectAtmosphere,
		onSelectMode,
		onSelectDirection,
		onSelectLaps,
		onSelectAiDifficulty,
		onSelectGridRivals,
		onSelectTransmission,
		onToggleRacingLine,
		onLaunch,
		onBack
	}: Props = $props();

	const MODE_OPTIONS: readonly { id: SessionMode; label: string }[] = [
		{ id: 'race', label: 'Grand Prix' },
		{ id: 'time-trial', label: 'Time Trial' }
	];
	const ATMOSPHERE_OPTIONS: readonly { id: TrackAtmosphereMode; label: string }[] = [
		{ id: 'auto', label: 'Circuit' },
		{ id: 'day', label: 'Day' },
		{ id: 'night', label: 'Night' }
	];
	const AI_OPTIONS: readonly { id: AiDifficultyId; label: string }[] = [
		{ id: 'rookie', label: 'Rookie' },
		{ id: 'club', label: 'Club' },
		{ id: 'pro', label: 'Pro' },
		{ id: 'ace', label: 'Ace' }
	];

	function buildSilhouette(track: TrackDefinition): { d: string; sx: number; sy: number } {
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
		const d = `M ${pts.map((p) => `${(p.x * scale + ox).toFixed(1)},${(p.z * scale + oy).toFixed(1)}`).join(' L ')} Z`;
		return { d, sx: pts[0].x * scale + ox, sy: pts[0].z * scale + oy };
	}

	const silhouettes = $derived(new Map(TRACK_CATALOG.map((t) => [t.id, buildSilhouette(t)])));
	const inactiveStroke = $derived(themeState.mode === 'night' ? '#8a8a83' : '#72726c');

	function medalBadgeStyle(medal: MedalTier): string {
		if (medal === 'gold')
			return 'background-color: var(--ka-medal-gold-bg); color: var(--ka-medal-gold-ink); border-color: var(--ka-medal-gold-border);';
		if (medal === 'silver')
			return 'background-color: var(--ka-medal-silver-bg); color: var(--ka-medal-silver-ink); border-color: var(--ka-medal-silver-border);';
		if (medal === 'bronze')
			return 'background-color: var(--ka-medal-bronze-bg); color: var(--ka-medal-bronze-ink); border-color: var(--ka-medal-bronze-border);';
		return 'background-color: var(--ka-hud-elevated); color: var(--ka-hud-muted); border-color: var(--ka-hud-border);';
	}

	function optionClass(active: boolean): string {
		return `rounded border px-2 py-1.5 text-center text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
			active
				? 'border-[#b92b27] bg-(--ka-warn-bg) text-(--ka-warn-ink)'
				: 'border-(--ka-hud-border) text-(--ka-hud-ink) hover:border-(--ka-border-strong)'
		}`;
	}
</script>

<div
	data-testid="level-select"
	class="pointer-events-none absolute inset-0 z-10 flex justify-end overflow-hidden"
>
	<!-- Right-anchored flat editorial sheet leaves the live 3D car turntable open on desktop -->
	<div
		class="pointer-events-auto flex h-full w-full flex-col overflow-y-auto border-l border-(--ka-hud-border) bg-(--ka-hud-panel) p-4 text-(--ka-hud-ink) backdrop-blur-md sm:p-6 lg:w-[64%] lg:max-w-3xl"
	>
		<header
			class="flex flex-wrap items-center justify-between gap-3 border-b border-(--ka-hud-border) pb-3.5"
		>
			<div>
				<h2 class="text-lg font-bold tracking-wide text-(--ka-hud-ink) uppercase sm:text-xl">
					Circuits, Rules &amp; Garage
				</h2>
				<p class="text-[11px] text-(--ka-hud-secondary)">
					All {TRACK_CATALOG.length} circuits open in Free Play. Beat par times to record medals.
				</p>
			</div>
			<div class="flex items-center gap-2">
				<button
					type="button"
					data-testid="select-back-btn"
					onclick={onBack}
					class="rounded border border-(--ka-hud-border) px-3 py-1.5 text-xs font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Back
				</button>
				<button
					type="button"
					data-testid="launch-track-btn"
					onclick={onLaunch}
					class="rounded bg-[#b92b27] px-4 py-1.5 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
				>
					Start Session
				</button>
			</div>
		</header>

		<!-- 6-Circuit Selector -->
		<section class="mt-4" aria-label="Circuits">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-[11px] font-semibold tracking-[0.18em] text-(--ka-hud-secondary) uppercase">
					{TRACK_CATALOG.length} Circuits (Free Play)
				</h3>
				<div class="flex items-center gap-1.5">
					<button
						type="button"
						data-testid="direction-forward"
						aria-pressed={raceConfig.direction === 'forward'}
						onclick={() => onSelectDirection('forward')}
						class={optionClass(raceConfig.direction === 'forward')}
					>
						Forward
					</button>
					<button
						type="button"
						data-testid="direction-reverse"
						aria-pressed={raceConfig.direction === 'reverse'}
						onclick={() => onSelectDirection('reverse')}
						class={optionClass(raceConfig.direction === 'reverse')}
					>
						Reverse
					</button>
				</div>
			</div>

			<div
				class="mt-2.5 grid grid-cols-1 divide-y divide-(--ka-hud-border) border-y border-(--ka-hud-border) sm:grid-cols-2 sm:divide-y-0"
			>
				{#each TRACK_CATALOG as track (track.id)}
					{@const rec = records[track.id] ?? {
						bestLapSeconds: null,
						medal: 'none',
						completedLaps: 0
					}}
					{@const active = selectedTrackId === track.id}
					{@const sil = silhouettes.get(track.id)}
					<button
						type="button"
						data-testid={`track-card-${track.id}`}
						aria-pressed={active}
						onclick={() => onSelectTrack(track.id)}
						class={`flex items-center justify-between gap-3 border-b border-(--ka-hud-border) px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none sm:odd:border-r ${
							active ? 'bg-(--ka-warn-bg)' : 'hover:bg-(--ka-hud-elevated)'
						}`}
					>
						<div class="min-w-0 flex-1">
							<div class="flex items-center gap-2">
								<span class="text-[10px] font-semibold text-(--ka-hud-muted) uppercase">
									#{track.levelNumber}
									{track.biome}
								</span>
								<span
									class="rounded border px-1 py-0.25 text-[9px] font-semibold uppercase"
									style={medalBadgeStyle(rec.medal)}
								>
									{rec.medal}
								</span>
							</div>
							<div class="mt-0.5 truncate text-sm font-bold text-(--ka-hud-ink)">
								{track.name}
							</div>
							<div class="font-mono text-[10px] text-(--ka-hud-secondary) tabular-nums">
								PB {formatLapTime(rec.bestLapSeconds)} · G {track.parTimes.gold}s
							</div>
						</div>
						{#if sil}
							<svg viewBox="0 0 64 64" class="h-11 w-11 shrink-0" aria-hidden="true">
								<path
									d={sil.d}
									fill="none"
									stroke={active ? '#b92b27' : inactiveStroke}
									stroke-width="3.2"
									stroke-linejoin="round"
								/>
								<circle cx={sil.sx} cy={sil.sy} r="3.2" fill="#b92b27" />
							</svg>
						{/if}
					</button>
				{/each}
			</div>
		</section>

		<!-- Race Rules & Assists -->
		<section
			class="mt-4 grid grid-cols-2 gap-3 border-b border-(--ka-hud-border) pb-4 sm:grid-cols-3"
			aria-label="Race Rules"
		>
			<div>
				<h3 class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
					Laps
				</h3>
				<div class="mt-1.5 grid grid-cols-4 gap-1">
					{#each RACE_LAP_OPTIONS as lapOpt (lapOpt)}
						<button
							type="button"
							data-testid={`laps-${lapOpt}`}
							aria-pressed={raceConfig.laps === lapOpt}
							onclick={() => onSelectLaps(lapOpt)}
							class={optionClass(raceConfig.laps === lapOpt)}
						>
							{lapOpt}
						</button>
					{/each}
				</div>
			</div>

			<div>
				<h3 class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
					AI Difficulty
				</h3>
				<div class="mt-1.5 grid grid-cols-2 gap-1">
					{#each AI_OPTIONS as opt (opt.id)}
						<button
							type="button"
							data-testid={`ai-${opt.id}`}
							aria-pressed={raceConfig.aiDifficulty === opt.id}
							onclick={() => onSelectAiDifficulty(opt.id)}
							class={optionClass(raceConfig.aiDifficulty === opt.id)}
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="col-span-2 sm:col-span-1">
				<div class="flex items-center justify-between">
					<label
						for="grid-rivals-slider"
						class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase"
					>
						Rivals
					</label>
					<span class="font-mono text-[10px] font-semibold text-(--ka-hud-ink) tabular-nums">
						{raceConfig.gridRivals === 0
							? 'Solo'
							: `${raceConfig.gridRivals} (${raceConfig.gridRivals + 1} cars)`}
					</span>
				</div>
				<input
					id="grid-rivals-slider"
					type="range"
					data-testid="grid-rivals-input"
					min="0"
					max={MAX_GRID_RIVALS}
					step="1"
					value={raceConfig.gridRivals}
					oninput={(e) => onSelectGridRivals(Number(e.currentTarget.value))}
					class="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded bg-(--ka-hud-track) accent-[#b92b27]"
				/>
			</div>

			<div>
				<h3 class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
					Mode
				</h3>
				<div class="mt-1.5 grid grid-cols-2 gap-1">
					{#each MODE_OPTIONS as opt (opt.id)}
						<button
							type="button"
							data-testid={`mode-${opt.id}`}
							aria-pressed={selectedMode === opt.id}
							onclick={() => onSelectMode(opt.id)}
							class={optionClass(selectedMode === opt.id)}
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>

			<div>
				<h3 class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
					Gearbox
				</h3>
				<div class="mt-1.5 grid grid-cols-2 gap-1">
					<button
						type="button"
						data-testid="tx-auto"
						aria-pressed={raceConfig.transmission === 'auto'}
						onclick={() => onSelectTransmission('auto')}
						class={optionClass(raceConfig.transmission === 'auto')}
					>
						Auto
					</button>
					<button
						type="button"
						data-testid="tx-manual"
						aria-pressed={raceConfig.transmission === 'manual'}
						onclick={() => onSelectTransmission('manual')}
						class={optionClass(raceConfig.transmission === 'manual')}
					>
						Q/E Man
					</button>
				</div>
			</div>

			<div class="col-span-2 sm:col-span-1">
				<h3 class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
					Lighting &amp; Line
				</h3>
				<div class="mt-1.5 grid grid-cols-4 gap-1">
					{#each ATMOSPHERE_OPTIONS as opt (opt.id)}
						<button
							type="button"
							data-testid={`atmosphere-${opt.id}`}
							aria-pressed={selectedAtmosphere === opt.id}
							onclick={() => onSelectAtmosphere(opt.id)}
							class={optionClass(selectedAtmosphere === opt.id)}
						>
							{opt.label}
						</button>
					{/each}
					<button
						type="button"
						data-testid="racing-line-toggle"
						aria-pressed={raceConfig.racingLineEnabled}
						onclick={onToggleRacingLine}
						class={optionClass(raceConfig.racingLineEnabled)}
					>
						{raceConfig.racingLineEnabled ? 'Line On' : 'Line Off'}
					</button>
				</div>
			</div>
		</section>

		<!-- Car Class, Livery & Handling -->
		<section class="mt-4 flex flex-col gap-3.5" aria-label="Garage">
			<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
				{#each CAR_SPECS as car (car.id)}
					{@const active = selectedCarId === car.id}
					<button
						type="button"
						data-testid={`car-card-${car.id}`}
						aria-pressed={active}
						onclick={() => onSelectCar(car.id)}
						class={`rounded border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
							active
								? 'border-[#b92b27] bg-(--ka-warn-bg)'
								: 'border-(--ka-hud-border) hover:border-(--ka-border-strong)'
						}`}
					>
						<div class="flex items-center justify-between gap-1.5">
							<span class="text-xs font-bold text-(--ka-hud-ink)">{car.name}</span>
							<span class="font-mono text-[9px] text-(--ka-hud-secondary)">{car.drivetrain}</span>
						</div>
						<div class="mt-2 space-y-1 text-[9px] text-(--ka-hud-muted)">
							<div class="flex items-center gap-1.5">
								<span class="w-8 uppercase">Spd</span>
								<div class="h-1 flex-1 overflow-hidden bg-(--ka-hud-track)">
									<div
										class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-(--ka-hud-ink)'}`}
										style={`width: ${car.stats.speed}%`}
									></div>
								</div>
							</div>
							<div class="flex items-center gap-1.5">
								<span class="w-8 uppercase">Grp</span>
								<div class="h-1 flex-1 overflow-hidden bg-(--ka-hud-track)">
									<div
										class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-(--ka-hud-ink)'}`}
										style={`width: ${car.stats.handling}%`}
									></div>
								</div>
							</div>
							<div class="flex items-center gap-1.5">
								<span class="w-8 uppercase">Dft</span>
								<div class="h-1 flex-1 overflow-hidden bg-(--ka-hud-track)">
									<div
										class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-(--ka-hud-ink)'}`}
										style={`width: ${car.stats.drift}%`}
									></div>
								</div>
							</div>
						</div>
					</button>
				{/each}
			</div>

			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase"
					>
						Livery
					</span>
					{#each LIVERIES as livery (livery.id)}
						{@const active = selectedLiveryId === livery.id}
						<button
							type="button"
							data-testid={`livery-${livery.id}`}
							aria-label={livery.name}
							aria-pressed={active}
							onclick={() => onSelectLivery(livery.id)}
							class={`h-6 w-6 rounded-full border-2 transition focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
								active ? 'scale-110 border-(--ka-hud-ink)' : 'border-(--ka-hud-border)'
							}`}
							style={`background-color: ${livery.hex}`}
						></button>
					{/each}
				</div>

				<div class="flex items-center gap-1.5">
					<span
						class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase"
					>
						Assist
					</span>
					{#each HANDLING_PRESETS as preset (preset.id)}
						<button
							type="button"
							data-testid={`handling-${preset.id}`}
							aria-pressed={selectedHandling === preset.id}
							onclick={() => onSelectHandling(preset.id)}
							class={optionClass(selectedHandling === preset.id)}
						>
							{preset.name}
						</button>
					{/each}
				</div>
			</div>
		</section>
	</div>
</div>
