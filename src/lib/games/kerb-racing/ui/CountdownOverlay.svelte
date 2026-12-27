<script lang="ts">
	import { VEHICLE_CONSTANTS } from '#lib/games/kerb-racing/physics/constants.js';

	interface Props {
		countdownActive: boolean;
		lightsLit: number;
		lightsOutActive: boolean;
		launchRpmNormalized: number;
	}

	let { countdownActive, lightsLit, lightsOutActive, launchRpmNormalized }: Props = $props();

	const rpm = $derived(
		Math.round(
			VEHICLE_CONSTANTS.idleRpm +
				launchRpmNormalized * (VEHICLE_CONSTANTS.maxRpm - VEHICLE_CONSTANTS.idleRpm)
		)
	);
	const inSweetSpot = $derived(launchRpmNormalized >= 0.6 && launchRpmNormalized <= 0.82);
	const overRev = $derived(launchRpmNormalized > 0.82);
	const fillColor = $derived(inSweetSpot ? '#2e7d52' : overRev ? '#b92b27' : 'var(--ka-hud-ink)');
</script>

{#if countdownActive || lightsOutActive}
	<div
		data-testid="countdown-overlay"
		class="pointer-events-none flex justify-center"
		aria-live="polite"
	>
		<div
			class="flex w-72 flex-col gap-2.5 rounded-xl border border-(--ka-hud-border) bg-(--ka-hud-panel) px-4 py-3 text-(--ka-hud-ink) shadow-xl backdrop-blur-md"
		>
			<div class="flex items-center justify-between gap-2">
				<span
					class="text-[11px] font-semibold tracking-[0.16em] text-(--ka-hud-secondary) uppercase"
				>
					{lightsOutActive ? 'Lights Out' : 'Starting Grid'}
				</span>
				<span
					data-testid="countdown-status"
					class="font-mono text-xs font-bold uppercase"
					style={lightsOutActive ? 'color: var(--ka-sage-ink);' : ''}
				>
					{lightsOutActive ? 'GO' : `${lightsLit} / 5`}
				</span>
			</div>

			<div
				class="flex items-center justify-between gap-2 rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-elevated) px-3 py-2"
			>
				{#each [1, 2, 3, 4, 5] as lamp (lamp)}
					{@const lit = !lightsOutActive && lamp <= lightsLit}
					<span
						data-testid={`start-lamp-${lamp}`}
						class="h-6 w-6 rounded-full border transition-colors"
						style={lightsOutActive
							? 'background-color: #2e7d52; border-color: #2e7d52;'
							: lit
								? 'background-color: #b92b27; border-color: #b92b27;'
								: 'background-color: var(--ka-hud-track); border-color: var(--ka-hud-border);'}
					></span>
				{/each}
			</div>

			{#if countdownActive}
				<div class="flex flex-col gap-1">
					<div class="flex items-center justify-between font-mono text-[10px]">
						<span class="text-(--ka-hud-secondary) uppercase">Feather RPM (60–82%)</span>
						<span class="font-semibold tabular-nums">{rpm} RPM</span>
					</div>
					<div class="relative h-2 w-full overflow-hidden rounded-full bg-(--ka-hud-track)">
						<div
							class="absolute top-0 bottom-0 opacity-30"
							style="left: 60%; width: 22%; background-color: #2e7d52;"
						></div>
						<div
							class="h-full origin-left"
							style={`background-color: ${fillColor}; transform: scaleX(${Math.max(0.03, launchRpmNormalized).toFixed(3)})`}
						></div>
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
