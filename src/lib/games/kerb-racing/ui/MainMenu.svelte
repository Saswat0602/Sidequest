<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatLapTime } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import type {
		CarSpec,
		HandlingPreset,
		LiveryOption
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import { KERB_MAX_DRIVER_LEVEL } from '#lib/games/kerb-racing/progression/economy.js';
	import type {
		RaceConfig,
		SessionMode,
		TrackRecord
	} from '#lib/games/kerb-racing/progression/types.js';
	import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { getLevelProgress, type WalletState } from '#lib/platform/progression/economy.js';
	import { themeState, toggleThemeMode } from '#lib/platform/theme.svelte.js';
	import KeycapBadges from '#lib/platform/ui/KeycapBadges.svelte';

	interface Props {
		track: TrackDefinition;
		car: CarSpec;
		livery: LiveryOption;
		handling: HandlingPreset;
		mode: SessionMode;
		raceConfig: RaceConfig;
		record: TrackRecord;
		wallet: WalletState;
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
		raceConfig,
		record,
		wallet,
		muted,
		onDriveNow,
		onOpenSelect,
		onToggleMute
	}: Props = $props();

	const lv = $derived(getLevelProgress(wallet.xp, KERB_MAX_DRIVER_LEVEL));

	const totalGridCars = $derived(raceConfig.gridRivals + 1);
	const controlBindings = $derived(
		raceConfig.transmission === 'manual'
			? [
					{ keys: ['WASD'], action: 'Drive' },
					{ keys: ['Q', 'E'], action: 'Shift' },
					{ keys: ['Space'], action: 'Drift' },
					{ keys: ['P'], action: 'Pause' }
				]
			: [
					{ keys: ['WASD'], action: 'Drive' },
					{ keys: ['Space'], action: 'Drift' },
					{ keys: ['R'], action: 'Reset' },
					{ keys: ['P'], action: 'Pause' }
				]
	);
</script>

<div data-testid="main-menu" class="pointer-events-none absolute inset-0 z-10 flex items-stretch">
	<aside
		class="pointer-events-auto flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-r border-(--ka-hud-border) bg-(--ka-hud-panel) p-6 text-(--ka-hud-ink) backdrop-blur-md sm:p-8"
	>
		<div>
			<div class="flex items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<span class="h-3 w-1 bg-[#b92b27]"></span>
					<span
						class="text-[11px] font-semibold tracking-[0.18em] text-(--ka-hud-secondary) uppercase"
					>
						Sim-Cade Circuit
					</span>
				</div>
				<div class="flex items-center gap-1.5">
					<button
						type="button"
						data-testid="menu-theme-toggle"
						aria-pressed={themeState.mode === 'night'}
						onclick={toggleThemeMode}
						class="rounded border border-(--ka-hud-border) px-2.5 py-1 text-[11px] font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
					>
						{themeState.mode === 'night' ? 'Night UI' : 'Day UI'}
					</button>
					<button
						type="button"
						onclick={onToggleMute}
						aria-pressed={muted}
						class="rounded border border-(--ka-hud-border) px-2.5 py-1 text-[11px] font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
					>
						{muted ? 'Audio Off' : 'Audio On'}
					</button>
				</div>
			</div>

			<h1 class="mt-4 text-4xl font-bold tracking-tight text-(--ka-hud-ink) uppercase">
				Kerb Racing
			</h1>
			<p class="mt-1.5 text-xs leading-relaxed text-(--ka-hud-secondary)">
				Attack braking zones, manage tyre heat, and race across {TRACK_CATALOG.length} distinct circuits
				with forward &amp; reverse layouts.
			</p>

			<dl class="mt-6 divide-y divide-(--ka-hud-border) border-y border-(--ka-hud-border) text-xs">
				<div class="py-3">
					<div
						class="flex items-center justify-between text-[11px] text-(--ka-hud-secondary) uppercase"
					>
						<span>
							Circuit {track.levelNumber}/{TRACK_CATALOG.length} · {track.biome}
							{raceConfig.direction === 'reverse' ? ' · REV' : ''}
						</span>
						<span class="font-semibold text-(--ka-hud-ink)">
							{record.medal.toUpperCase()} MEDAL
						</span>
					</div>
					<div class="mt-1 text-lg font-bold text-(--ka-hud-ink)">{track.name}</div>
					<div class="mt-0.5 text-xs text-(--ka-hud-secondary)">{track.subtitle}</div>
				</div>

				<div class="flex items-center justify-between gap-2 py-2.5">
					<dt class="text-(--ka-hud-secondary) uppercase">Car &amp; Setup</dt>
					<dd class="flex items-center gap-2 font-medium text-(--ka-hud-ink)">
						<span
							class="inline-block h-2.5 w-2.5 rounded-full border border-(--ka-hud-border)"
							style={`background-color: ${livery.hex}`}
						></span>
						<span>{car.name} · {handling.name}</span>
					</dd>
				</div>

				<div class="flex items-center justify-between gap-2 py-2.5">
					<dt class="text-(--ka-hud-secondary) uppercase">Session</dt>
					<dd class="font-mono text-(--ka-hud-ink) tabular-nums">
						{raceConfig.laps}L · {raceConfig.aiDifficulty.toUpperCase()} · {raceConfig.transmission ===
						'manual'
							? 'MAN'
							: 'AUTO'} · {mode === 'time-trial'
							? 'TT'
							: totalGridCars === 1
								? 'SOLO'
								: `${totalGridCars} CARS`}
					</dd>
				</div>

				<div class="flex items-center justify-between gap-2 py-2.5">
					<dt class="text-(--ka-hud-secondary) uppercase">Personal Best</dt>
					<dd class="font-mono font-semibold text-(--ka-hud-ink) tabular-nums">
						{formatLapTime(record.bestLapSeconds)}
					</dd>
				</div>

				<div class="py-2.5" data-testid="menu-driver-wallet">
					<div class="flex items-center justify-between font-mono text-[11px] tabular-nums">
						<span class="font-bold text-(--ka-hud-ink)">Driver Lv.{lv.level}</span>
						<span class="font-bold text-(--ka-warn-ink)">{wallet.coins} Cr</span>
					</div>
					<div class="mt-1.5 h-1.5 w-full overflow-hidden bg-(--ka-hud-track)">
						<div
							class="h-full bg-[#b92b27]"
							style={`width: ${Math.round(lv.progress * 100)}%`}
						></div>
					</div>
				</div>
			</dl>
		</div>

		<div class="mt-6 flex flex-col gap-2.5">
			<button
				type="button"
				data-testid="drive-now-btn"
				onclick={onDriveNow}
				class="w-full rounded bg-[#b92b27] px-5 py-3 text-sm font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#9f221f] focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				{#if mode === 'time-trial'}
					Time Trial ({raceConfig.laps} {raceConfig.laps === 1 ? 'Lap' : 'Laps'})
				{:else if totalGridCars === 1}
					Solo Race ({raceConfig.laps} {raceConfig.laps === 1 ? 'Lap' : 'Laps'})
				{:else}
					Start {totalGridCars}-Car Race ({raceConfig.laps}
					{raceConfig.laps === 1 ? 'Lap' : 'Laps'})
				{/if}
			</button>

			<button
				type="button"
				data-testid="open-select-btn"
				onclick={onOpenSelect}
				class="w-full rounded border border-(--ka-hud-border) px-5 py-2.5 text-sm font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
			>
				Circuits, Rules &amp; Garage
			</button>

			<a
				href={resolve('/')}
				data-testid="back-to-hub-link"
				class="inline-flex w-full items-center justify-center gap-1.5 px-5 py-2 text-xs font-medium text-(--ka-hud-secondary) transition-colors hover:text-(--ka-hud-ink) focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none"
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

			{#if platformPrefs.controlHints}
				<div class="border-t border-(--ka-hud-border) pt-3">
					<KeycapBadges compact bindings={controlBindings} />
				</div>
			{/if}
		</div>
	</aside>
</div>
