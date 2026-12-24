<script lang="ts">
	import type { PacmanMazeId } from '#lib/games/pacman/game/maze-variants.js';
	import { PACMAN_FRUIT_COLORS } from '#lib/games/pacman/game/snapshot.js';
	import type { FruitId, PacmanHudSnapshot } from '#lib/games/pacman/game/types.js';
	import PacmanGuideCard from '#lib/games/pacman/ui/PacmanGuideCard.svelte';
	import PacmanTelemetryPanel from '#lib/games/pacman/ui/PacmanTelemetryPanel.svelte';
	import { themeState } from '#lib/platform/theme.svelte.js';

	interface Props {
		snapshot: PacmanHudSnapshot;
		displayHigh: number;
		mazeId: PacmanMazeId;
		fruitHistory: readonly FruitId[];
		aiDebug: boolean;
		onToggleAi: () => void;
	}

	let { snapshot, displayHigh, mazeId, fruitHistory, aiDebug, onToggleAi }: Props = $props();

	const cobaltInk = $derived(themeState.mode === 'night' ? '#7caae0' : '#1d4675');
	const modeBadgeText = $derived(snapshot.frightTimer > 0 ? 'FRIGHT' : snapshot.globalMode);
</script>

<aside
	class="order-1 flex shrink-0 flex-col gap-5 lg:order-2 lg:w-76 lg:justify-center lg:border-l lg:border-(--ka-border) lg:pl-7 xl:w-84"
	aria-label="Scoreboard and Ghost AI Console"
>
	<div
		data-testid="pacman-hud"
		class="max-lg:border-b max-lg:border-(--ka-border) max-lg:px-1 max-lg:pb-2"
	>
		<div
			class="flex flex-wrap items-center justify-between gap-2 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-4"
		>
			<div>
				<div class="text-[10px] font-bold tracking-wider text-(--ka-warn-ink) uppercase">1UP</div>
				<div data-testid="pacman-score" class="font-mono text-sm font-bold tabular-nums lg:text-xl">
					{String(snapshot.score).padStart(2, '0')}
				</div>
			</div>
			<div>
				<div class="text-[10px] font-bold tracking-wider uppercase" style={`color: ${cobaltInk};`}>
					{mazeId === 'classic' ? 'High Score' : `${mazeId} Best`}
				</div>
				<div data-testid="pacman-high" class="font-mono text-sm font-bold tabular-nums lg:text-xl">
					{String(displayHigh).padStart(2, '0')}
				</div>
			</div>
			<div>
				<div class="text-[10px] font-bold tracking-wider text-(--ka-ink-muted) uppercase">
					Level
				</div>
				<div
					data-testid="pacman-level"
					class="font-mono text-sm font-bold tabular-nums lg:text-base"
				>
					{String(snapshot.level).padStart(2, '0')}
				</div>
			</div>
			<div class="hidden sm:block">
				<div class="text-[10px] font-bold tracking-wider text-(--ka-ink-muted) uppercase">Mode</div>
				<div
					data-testid="pacman-mode"
					class="font-mono text-xs font-bold lg:text-sm"
					style={`color: ${cobaltInk};`}
				>
					{modeBadgeText}
				</div>
			</div>
			<div
				class="flex items-center gap-3 lg:col-span-2 lg:justify-between lg:border-t lg:border-(--ka-border) lg:pt-3"
			>
				<div class="flex items-center gap-2.5">
					<div
						data-testid="pacman-lives"
						aria-label={`Lives remaining: ${snapshot.lives}`}
						class="flex items-center gap-1"
					>
						{#each Array.from({ length: Math.max(0, snapshot.lives - 1) }, (_, idx) => idx) as idx (idx)}
							<svg viewBox="0 0 20 20" class="h-4 w-4" aria-hidden="true">
								<path d="M10 10 L18 5 A9 9 0 1 0 18 15 Z" fill="#f5c948" />
							</svg>
						{/each}
					</div>
					<div
						data-testid="pacman-fruits"
						class="hidden items-center gap-1 sm:flex"
						aria-hidden="true"
					>
						{#each fruitHistory as fruitId, idx (`${fruitId}-${idx}`)}
							<span
								class="inline-block h-2.5 w-2.5 rounded-full"
								style={`background-color:${PACMAN_FRUIT_COLORS[fruitId]};`}
								title={fruitId}
							></span>
						{/each}
					</div>
				</div>
				<button
					type="button"
					data-testid="pacman-ai-toggle"
					aria-pressed={aiDebug}
					onclick={(e) => {
						e.currentTarget.blur();
						onToggleAi();
					}}
					class={`inline-flex min-h-8 cursor-pointer items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors ${
						aiDebug
							? 'bg-[#255387] text-white'
							: 'bg-(--ka-subtle) text-(--ka-ink-secondary) hover:text-(--ka-ink)'
					}`}
				>
					<span>AI Debug</span>
					<span class="hidden font-mono text-[10px] opacity-80 sm:inline">T</span>
				</button>
			</div>
		</div>
	</div>
	{#if aiDebug}
		<PacmanTelemetryPanel {snapshot} />
	{:else}
		<PacmanGuideCard />
	{/if}
</aside>
