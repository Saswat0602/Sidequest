<script lang="ts">
	import type { TouchInputOverride } from '#lib/platform/input/types.js';

	interface Props {
		onTouchChange: (touch: TouchInputOverride | null) => void;
	}

	let { onTouchChange }: Props = $props();

	let leftActive = $state(false);
	let rightActive = $state(false);
	let throttleActive = $state(false);
	let brakeActive = $state(false);
	let driftActive = $state(false);

	const pointers = {
		left: new Set<number>(),
		right: new Set<number>(),
		throttle: new Set<number>(),
		brake: new Set<number>(),
		drift: new Set<number>()
	};

	type ControlKey = keyof typeof pointers;

	function syncState(): void {
		leftActive = pointers.left.size > 0;
		rightActive = pointers.right.size > 0;
		throttleActive = pointers.throttle.size > 0;
		brakeActive = pointers.brake.size > 0;
		driftActive = pointers.drift.size > 0;

		const steer = (rightActive ? 1 : 0) - (leftActive ? 1 : 0);
		const throttle = throttleActive ? 1 : 0;
		const brake = brakeActive ? 1 : 0;
		const handbrake = driftActive;

		if (steer === 0 && throttle === 0 && brake === 0 && !handbrake) {
			onTouchChange(null);
		} else {
			onTouchChange({ throttle, brake, steer, handbrake });
		}
	}

	function handleDown(key: ControlKey, event: PointerEvent): void {
		event.preventDefault();
		const target = event.currentTarget as HTMLElement;
		if (typeof target.setPointerCapture === 'function') {
			try {
				target.setPointerCapture(event.pointerId);
			} catch {
				// Ignore synthetic pointer events without active hardware capture
			}
		}
		pointers[key].add(event.pointerId);
		syncState();
	}

	function handleUp(key: ControlKey, event: PointerEvent): void {
		event.preventDefault();
		pointers[key].delete(event.pointerId);
		syncState();
	}

	$effect(() => {
		return () => {
			onTouchChange(null);
		};
	});
</script>

<div
	data-testid="touch-controls"
	class="pointer-events-none flex w-full items-end justify-between gap-2 pb-1 select-none"
	style="touch-action: none;"
>
	<!-- Left Steer Cluster -->
	<div class="pointer-events-auto flex items-center gap-2">
		<button
			type="button"
			data-testid="touch-steer-left"
			aria-label="Steer Left"
			aria-pressed={leftActive}
			onpointerdown={(e) => handleDown('left', e)}
			onpointerup={(e) => handleUp('left', e)}
			onpointercancel={(e) => handleUp('left', e)}
			onlostpointercapture={(e) => handleUp('left', e)}
			class={`flex h-14 w-14 items-center justify-center rounded-xl border text-lg font-bold backdrop-blur-md transition-colors ${
				leftActive
					? 'border-[#b92b27] bg-[#b92b27] text-white'
					: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] text-[var(--ka-hud-ink)]'
			}`}
		>
			◀
		</button>
		<button
			type="button"
			data-testid="touch-steer-right"
			aria-label="Steer Right"
			aria-pressed={rightActive}
			onpointerdown={(e) => handleDown('right', e)}
			onpointerup={(e) => handleUp('right', e)}
			onpointercancel={(e) => handleUp('right', e)}
			onlostpointercapture={(e) => handleUp('right', e)}
			class={`flex h-14 w-14 items-center justify-center rounded-xl border text-lg font-bold backdrop-blur-md transition-colors ${
				rightActive
					? 'border-[#b92b27] bg-[#b92b27] text-white'
					: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] text-[var(--ka-hud-ink)]'
			}`}
		>
			▶
		</button>
	</div>

	<!-- Right Pedals Cluster -->
	<div class="pointer-events-auto flex items-center gap-2">
		<button
			type="button"
			data-testid="touch-drift"
			aria-label="Handbrake Drift"
			aria-pressed={driftActive}
			onpointerdown={(e) => handleDown('drift', e)}
			onpointerup={(e) => handleUp('drift', e)}
			onpointercancel={(e) => handleUp('drift', e)}
			onlostpointercapture={(e) => handleUp('drift', e)}
			class={`flex h-12 w-12 items-center justify-center rounded-xl border text-[10px] font-bold tracking-wider uppercase backdrop-blur-md transition-colors ${
				driftActive
					? 'border-[#b92b27] bg-[#b92b27] text-white'
					: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] text-[var(--ka-hud-secondary)]'
			}`}
		>
			Drift
		</button>
		<button
			type="button"
			data-testid="touch-brake"
			aria-label="Brake or Reverse"
			aria-pressed={brakeActive}
			onpointerdown={(e) => handleDown('brake', e)}
			onpointerup={(e) => handleUp('brake', e)}
			onpointercancel={(e) => handleUp('brake', e)}
			onlostpointercapture={(e) => handleUp('brake', e)}
			class={`flex h-14 w-14 items-center justify-center rounded-xl border text-xs font-bold tracking-wider uppercase backdrop-blur-md transition-colors ${
				brakeActive
					? 'border-[#b92b27] bg-[#b92b27] text-white'
					: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] text-[var(--ka-hud-ink)]'
			}`}
		>
			Brk
		</button>
		<button
			type="button"
			data-testid="touch-throttle"
			aria-label="Throttle Gas"
			aria-pressed={throttleActive}
			onpointerdown={(e) => handleDown('throttle', e)}
			onpointerup={(e) => handleUp('throttle', e)}
			onpointercancel={(e) => handleUp('throttle', e)}
			onlostpointercapture={(e) => handleUp('throttle', e)}
			class={`flex h-14 w-16 items-center justify-center rounded-xl border text-xs font-bold tracking-wider uppercase backdrop-blur-md transition-colors ${
				throttleActive
					? 'border-[#2e7d52] bg-[#2e7d52] text-white'
					: 'border-[var(--ka-hud-border)] bg-[var(--ka-hud-panel)] text-[var(--ka-hud-ink)]'
			}`}
		>
			Gas
		</button>
	</div>
</div>
