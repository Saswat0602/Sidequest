<script lang="ts">
	import type { PacmanHudSnapshot } from '#lib/games/pacman/game/types.js';

	interface Props {
		snapshot: PacmanHudSnapshot;
	}

	let { snapshot }: Props = $props();

	const modeText = $derived(
		snapshot.frightTimer > 0 ? `FRIGHT (${snapshot.frightTimer.toFixed(1)}s)` : snapshot.globalMode
	);
	const waveTimerText = $derived(
		Number.isFinite(snapshot.waveTimer) ? `${Math.max(0, snapshot.waveTimer).toFixed(1)}s` : 'PERM'
	);
	const elroyText = $derived(
		snapshot.elroyLevel > 0
			? `ELROY ${snapshot.elroyLevel}`
			: snapshot.elroySuspended
				? 'PAUSED'
				: 'OFF'
	);
</script>

<aside
	data-testid="pacman-telemetry-panel"
	aria-label="1980 Ghost AI Telemetry"
	class="flex max-h-[calc(100%-5rem)] w-56 shrink-0 flex-col gap-3 overflow-y-auto rounded-xl border border-(--ka-border) bg-(--ka-surface)/95 p-3 text-xs text-(--ka-ink) shadow-lg backdrop-blur-sm max-lg:absolute max-lg:top-16 max-lg:right-3 max-lg:z-15 lg:max-h-[calc(100dvh-16rem)] lg:w-full lg:bg-(--ka-surface) lg:p-4 lg:shadow-none"
>
	<div
		class="border-b border-(--ka-border) pb-2 text-[11px] font-bold tracking-[0.14em] text-(--ka-ink-muted) uppercase"
	>
		1980 AI Telemetry
	</div>

	<dl class="mt-2.5 space-y-1.5 text-[11px]">
		<div class="flex justify-between gap-2">
			<dt class="text-(--ka-ink-secondary)">Wave Mode</dt>
			<dd class="font-mono font-bold text-(--ka-ink)">{modeText}</dd>
		</div>
		<div class="flex justify-between gap-2">
			<dt class="text-(--ka-ink-secondary)">Wave Timer</dt>
			<dd class="font-mono font-semibold">{waveTimerText}</dd>
		</div>
		<div class="flex justify-between gap-2">
			<dt class="text-(--ka-ink-secondary)">Dots Left</dt>
			<dd class="font-mono font-semibold">{snapshot.remainingDots} / {snapshot.totalDots}</dd>
		</div>
		<div class="flex justify-between gap-2">
			<dt class="text-(--ka-ink-secondary)">House Counter</dt>
			<dd class="font-mono font-semibold">
				{snapshot.useGlobalCounter ? `GLOBAL (${snapshot.globalDots})` : 'INDIV'}
			</dd>
		</div>
		<div class="flex justify-between gap-2">
			<dt class="text-(--ka-ink-secondary)">Cruise Elroy</dt>
			<dd
				class={`font-mono font-bold ${
					snapshot.elroyLevel > 0 ? 'text-[#b92b27]' : 'text-(--ka-ink-muted)'
				}`}
			>
				{elroyText}
			</dd>
		</div>
	</dl>

	<div
		class="mt-4 mb-1.5 text-[10px] font-semibold tracking-[0.14em] text-(--ka-ink-muted) uppercase"
	>
		Ghost Targets
	</div>
	<div class="space-y-1.5">
		{#each snapshot.ghosts as ghost (ghost.id)}
			<div class="rounded-lg border border-(--ka-border) bg-(--ka-subtle) p-2">
				<div class="flex items-center justify-between font-bold">
					<span class="inline-flex items-center gap-1.5">
						<span
							class="inline-block h-2 w-2 rounded-full"
							style={`background-color:${ghost.color};`}
						></span>
						<span>{ghost.name}</span>
					</span>
					<span class="font-mono text-[10px] text-(--ka-ink-secondary)">{ghost.state}</span>
				</div>
				<div class="mt-0.5 font-mono text-[10px] text-(--ka-ink-muted)">
					TGT: ({ghost.targetX}, {ghost.targetY})
				</div>
			</div>
		{/each}
	</div>

	<ul
		class="mt-auto space-y-1 border-t border-(--ka-border) pt-2.5 text-[10px] leading-relaxed text-(--ka-ink-secondary)"
	>
		<li><strong>×</strong> Red-Zone: No UP turns</li>
		<li><strong>■</strong> Pinky: UP overflow (-4,-4)</li>
		<li><strong>--</strong> Inky: 2× Blinky→Pac+2</li>
		<li><strong>◯</strong> Clyde: 8-tile shy radius</li>
	</ul>
</aside>
