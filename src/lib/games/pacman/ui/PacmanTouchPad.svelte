<script lang="ts">
	import type { Direction } from '#lib/games/pacman/game/types.js';

	let {
		onPress
	}: {
		onPress: (event: PointerEvent, dir: Direction) => void;
	} = $props();

	const btnClass =
		'flex h-11 items-center justify-center rounded-lg border border-[#255387] bg-(--ka-surface) text-base font-bold text-(--ka-ink) active:bg-[#255387] active:text-white';
</script>

<div
	data-testid="pacman-touch-dpad"
	class="grid w-36 shrink-0 touch-none grid-cols-3 gap-1.5 self-center pb-1 landscape:pr-2"
	aria-label="Touch directional pad"
>
	<div></div>
	<button
		type="button"
		data-testid="pacman-dpad-up"
		aria-label="Move Up"
		onpointerdown={(e) => onPress(e, 'UP')}
		class={btnClass}
	>
		▲
	</button>
	<div></div>
	<button
		type="button"
		data-testid="pacman-dpad-left"
		aria-label="Move Left"
		onpointerdown={(e) => onPress(e, 'LEFT')}
		class={btnClass}
	>
		◀
	</button>
	<button
		type="button"
		data-testid="pacman-dpad-down"
		aria-label="Move Down"
		onpointerdown={(e) => onPress(e, 'DOWN')}
		class={btnClass}
	>
		▼
	</button>
	<button
		type="button"
		data-testid="pacman-dpad-right"
		aria-label="Move Right"
		onpointerdown={(e) => onPress(e, 'RIGHT')}
		class={btnClass}
	>
		▶
	</button>
</div>
