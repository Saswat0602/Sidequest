<script lang="ts">
	import { themeState } from '#lib/platform/theme.svelte.js';

	const isNight = $derived(themeState.mode === 'night');
	const ghostRows = $derived([
		{
			name: 'Blinky',
			role: 'Direct chaser · Cruise Elroy speedups',
			color: '#d94440',
			ink: isNight ? '#e05a55' : '#9f221f'
		},
		{
			name: 'Pinky',
			role: 'Ambush · 4 tiles ahead (+UP bug)',
			color: '#e594d4',
			ink: isNight ? '#e594d4' : '#8c3179'
		},
		{
			name: 'Inky',
			role: 'Flanker · Doubles Blinky pivot vector',
			color: '#4eaec9',
			ink: isNight ? '#7cd7ef' : '#1b657a'
		},
		{
			name: 'Clyde',
			role: 'Wildcard · Retreats within 8 tiles',
			color: '#d9843b',
			ink: isNight ? '#db8c5a' : '#8a4419'
		}
	]);
</script>

<section
	class="hidden flex-col gap-3.5 rounded-xl border border-(--ka-border) bg-(--ka-surface) p-4 text-xs text-(--ka-ink) lg:flex"
	aria-label="Ghost Cast and Arcade Scoring"
>
	<div>
		<p class="text-[10px] font-bold tracking-[0.14em] text-(--ka-ink-muted) uppercase">
			1980 Ghost Roster
		</p>
		<ul class="mt-2.5 space-y-2">
			{#each ghostRows as ghost (ghost.name)}
				<li
					class="flex items-start gap-2.5 rounded-lg border border-(--ka-border) bg-(--ka-subtle) px-3 py-2"
				>
					<span
						class="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
						style={`background-color:${ghost.color};`}
					></span>
					<div class="min-w-0">
						<p class="text-xs font-bold" style={`color:${ghost.ink};`}>{ghost.name}</p>
						<p class="text-[11px] leading-snug text-(--ka-ink-secondary)">{ghost.role}</p>
					</div>
				</li>
			{/each}
		</ul>
	</div>

	<div class="space-y-2 border-t border-(--ka-border) pt-3 text-[11px] text-(--ka-ink-secondary)">
		<div class="flex items-center justify-between">
			<span>Dots / Power Pellets</span>
			<span class="font-mono font-semibold text-(--ka-ink)">10 / 50 pts</span>
		</div>
		<div class="flex items-center justify-between">
			<span>Frightened Ghost Chain</span>
			<span class="font-mono font-semibold text-(--ka-ink)">200–1600</span>
		</div>
		<div class="flex items-center justify-between">
			<span>Controls</span>
			<span class="font-mono font-semibold text-(--ka-ink)">WASD / Arrows</span>
		</div>
	</div>
</section>
