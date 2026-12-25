<script lang="ts">
	import {
		CAR_SPECS,
		HANDLING_PRESETS,
		LIVERIES,
		type CarId,
		type HandlingPresetId,
		type LiveryId
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import {
		CAR_UNLOCK_RULES,
		formatGarageStatDelta,
		GARAGE_UPGRADE_TRACKS,
		getGarageUpgradeCost,
		KERB_MAX_DRIVER_LEVEL,
		LIVERY_UNLOCK_RULES
	} from '#lib/games/kerb-racing/progression/economy.js';
	import type { GarageUpgrades, SessionMode } from '#lib/games/kerb-racing/progression/types.js';
	import { getLevelProgress, type WalletState } from '#lib/platform/progression/economy.js';

	interface Props {
		wallet: WalletState;
		unlockedCars: readonly CarId[];
		unlockedLiveries: readonly LiveryId[];
		carUpgrades: GarageUpgrades;
		selectedCarId: CarId;
		selectedLiveryId: LiveryId;
		selectedHandling: HandlingPresetId;
		selectedMode: SessionMode;
		busyKey: string | null;
		shopError: string | null;
		onSelectCar: (id: CarId) => void;
		onSelectLivery: (id: LiveryId) => void;
		onSelectHandling: (id: HandlingPresetId) => void;
		onPurchase: (kind: 'car' | 'livery' | 'upgrade', itemId: string) => void;
	}

	let {
		wallet,
		unlockedCars,
		unlockedLiveries,
		carUpgrades,
		selectedCarId,
		selectedLiveryId,
		selectedHandling,
		selectedMode,
		busyKey,
		shopError,
		onSelectCar,
		onSelectLivery,
		onSelectHandling,
		onPurchase
	}: Props = $props();

	const lv = $derived(getLevelProgress(wallet.xp, KERB_MAX_DRIVER_LEVEL));
	const optionClass = (active: boolean): string =>
		`rounded border px-2 py-1 text-center text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none ${
			active
				? 'border-[#b92b27] bg-(--ka-warn-bg) text-(--ka-warn-ink)'
				: 'border-(--ka-hud-border) text-(--ka-hud-ink) hover:border-(--ka-border-strong)'
		}`;
</script>

<section class="mt-4 flex flex-col gap-3.5" aria-label="Garage">
	<div
		class="flex flex-wrap items-center justify-between gap-2 border-b border-(--ka-hud-border) pb-2.5 text-xs"
	>
		<div class="min-w-44 flex-1">
			<div class="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
				<span class="font-bold text-(--ka-hud-ink)">Driver Lv.{lv.level}</span>
				<span class="text-(--ka-hud-secondary)">
					{lv.isMaxLevel ? 'MAX' : `${lv.currentXp}/${lv.nextLevelXp} XP`}
				</span>
			</div>
			<div class="mt-1 h-1.5 w-full overflow-hidden bg-(--ka-hud-track)">
				<div
					class="h-full bg-[#b92b27] transition-colors"
					style={`width: ${Math.round(lv.progress * 100)}%`}
				></div>
			</div>
		</div>
		<div class="font-mono text-xs font-bold text-(--ka-warn-ink) tabular-nums">
			{wallet.coins} Cr
		</div>
	</div>

	{#if shopError}
		<div
			role="alert"
			class="rounded border border-[#b92b27] bg-(--ka-warn-bg) px-2.5 py-1.5 text-[11px] font-medium text-(--ka-warn-ink)"
		>
			{shopError}
		</div>
	{/if}

	<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
		{#each CAR_SPECS as car (car.id)}
			{@const unlocked = unlockedCars.includes(car.id)}
			{@const active = selectedCarId === car.id && unlocked}
			{@const rule = CAR_UNLOCK_RULES[car.id]}
			{@const canBuy = wallet.level >= rule.minLevel && wallet.coins >= rule.coinCost}
			{@const isBusy = busyKey === `car:${car.id}`}
			<div
				class={`flex flex-col justify-between rounded border p-2.5 transition-colors ${
					active
						? 'border-[#b92b27] bg-(--ka-warn-bg)'
						: 'border-(--ka-hud-border) hover:border-(--ka-border-strong)'
				}`}
			>
				<button
					type="button"
					data-testid={`car-card-${car.id}`}
					aria-pressed={active}
					disabled={!unlocked}
					onclick={() => onSelectCar(car.id)}
					class="text-left focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none disabled:opacity-50"
				>
					<div class="flex items-center justify-between gap-1">
						<span class="text-xs font-bold text-(--ka-hud-ink)">{car.name}</span>
						<span class="font-mono text-[9px] text-(--ka-hud-secondary)">{car.drivetrain}</span>
					</div>
					{#if !unlocked}
						<div class="mt-1 font-mono text-[10px] font-semibold text-(--ka-warn-ink)">
							Lv.{rule.minLevel} · {rule.coinCost} Cr
						</div>
					{/if}
					<div class="mt-2 space-y-1 text-[9px] text-(--ka-hud-muted)">
						{#each [['Spd', car.stats.speed], ['Grp', car.stats.handling], ['Dft', car.stats.drift]] as [label, val] (label)}
							<div class="flex items-center gap-1.5">
								<span class="w-7 uppercase">{label}</span>
								<div class="h-1 flex-1 overflow-hidden bg-(--ka-hud-track)">
									<div
										class={`h-full ${active ? 'bg-[#b92b27]' : 'bg-(--ka-hud-ink)'}`}
										style={`width: ${val}%`}
									></div>
								</div>
							</div>
						{/each}
					</div>
				</button>
				{#if !unlocked}
					<button
						type="button"
						data-testid={`unlock-car-${car.id}`}
						disabled={!canBuy || isBusy}
						onclick={() => onPurchase('car', car.id)}
						class="mt-2 w-full rounded bg-(--ka-cta-bg) px-2 py-1 text-[10px] font-semibold text-(--ka-cta-ink) transition-colors hover:bg-(--ka-cta-hover) disabled:opacity-50"
					>
						{isBusy
							? 'Unlocking...'
							: wallet.level < rule.minLevel
								? `Need Lv.${rule.minLevel}`
								: `Unlock ${rule.coinCost} Cr`}
					</button>
				{/if}
			</div>
		{/each}
	</div>

	<div class="flex flex-wrap items-center justify-between gap-2.5">
		<div class="flex flex-wrap items-center gap-1.5">
			<span class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
				Livery
			</span>
			{#each LIVERIES as livery (livery.id)}
				{@const unlocked = unlockedLiveries.includes(livery.id)}
				{@const active = selectedLiveryId === livery.id && unlocked}
				{@const rule = LIVERY_UNLOCK_RULES[livery.id]}
				{@const canBuy = wallet.level >= rule.minLevel && wallet.coins >= rule.coinCost}
				<button
					type="button"
					data-testid={`livery-${livery.id}`}
					title={unlocked
						? livery.name
						: `${livery.name} · Lv.${rule.minLevel} · ${rule.coinCost} Cr`}
					aria-label={unlocked
						? livery.name
						: `${livery.name} locked Lv.${rule.minLevel} ${rule.coinCost} Cr`}
					aria-pressed={active}
					disabled={!unlocked && (!canBuy || busyKey === `livery:${livery.id}`)}
					onclick={() => (unlocked ? onSelectLivery(livery.id) : onPurchase('livery', livery.id))}
					class={`relative h-6 w-6 rounded-full border-2 transition focus-visible:ring-2 focus-visible:ring-[#b92b27] focus-visible:outline-none disabled:opacity-50 ${
						active
							? 'scale-110 border-(--ka-hud-ink)'
							: unlocked
								? 'border-(--ka-hud-border)'
								: 'border-(--ka-border-strong)'
					}`}
					style={`background-color: ${livery.hex}`}
				></button>
			{/each}
		</div>

		<div class="flex items-center gap-1.5">
			<span class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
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

	<div class="border-t border-(--ka-hud-border) pt-3">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h3 class="text-[10px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase">
				Garage Upgrades
			</h3>
			<span data-testid="spec-class-notice" class="font-mono text-[10px] text-(--ka-hud-secondary)">
				{selectedMode === 'time-trial'
					? 'Time Trial: Stock spec (fair lap records)'
					: 'Grand Prix: Tuned spec active'}
			</span>
		</div>
		<div class="mt-2 divide-y divide-(--ka-hud-border) border-y border-(--ka-hud-border)">
			{#each GARAGE_UPGRADE_TRACKS as spec (spec.id)}
				{@const trackId = spec.id}
				{@const rank = carUpgrades[trackId]}
				{@const maxed = rank >= spec.maxRank}
				{@const cost = getGarageUpgradeCost(trackId, rank)}
				{@const isBusy = busyKey === `upgrade:${trackId}`}
				<div class="flex items-center justify-between gap-2 py-2 text-[11px]">
					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-2">
							<span class="font-bold text-(--ka-hud-ink)">{spec.label}</span>
							<span class="font-mono text-[10px] text-(--ka-hud-secondary) tabular-nums">
								{rank}/{spec.maxRank} · {formatGarageStatDelta(trackId, rank)}
							</span>
						</div>
						<div class="mt-1 flex gap-0.5">
							{#each [1, 2, 3, 4, 5] as pip (pip)}
								<span class={`h-1 w-5 ${pip <= rank ? 'bg-[#b92b27]' : 'bg-(--ka-hud-track)'}`}
								></span>
							{/each}
						</div>
					</div>
					<button
						type="button"
						data-testid={`upgrade-${trackId}`}
						disabled={maxed || wallet.coins < cost || isBusy}
						onclick={() => onPurchase('upgrade', trackId)}
						class="shrink-0 rounded border border-(--ka-hud-border) px-2.5 py-1 font-mono text-[10px] font-semibold text-(--ka-hud-ink) transition-colors hover:bg-(--ka-hud-elevated) disabled:opacity-50"
					>
						{maxed ? 'MAX' : isBusy ? '...' : `${cost} Cr`}
					</button>
				</div>
			{/each}
		</div>
	</div>
</section>
