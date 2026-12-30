<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { SessionMode, TransmissionMode } from '#lib/games/kerb-racing/progression/types.js';
	import { trySetPointerCapture } from '#lib/platform/input/surface-guards.js';
	import type { TouchInputOverride } from '#lib/platform/input/types.js';

	interface Props {
		transmission?: TransmissionMode;
		mode?: SessionMode;
		onTouchChange: (touch: TouchInputOverride | null) => void;
		onReset?: () => void;
		onShiftUp?: () => void;
		onShiftDown?: () => void;
		onRewindChange?: (held: boolean) => void;
	}

	let {
		transmission = 'auto',
		mode = 'race',
		onTouchChange,
		onReset,
		onShiftUp,
		onShiftDown,
		onRewindChange
	}: Props = $props();

	let leftActive = $state(false);
	let rightActive = $state(false);
	let analogSteer = $state(0);
	let steerPointerId: number | null = null;
	let steerPadEl: HTMLDivElement | null = null;
	let throttleActive = $state(false);
	let brakeActive = $state(false);
	let driftActive = $state(false);
	let rewindActive = $state(false);

	const pointers = {
		throttle: new Set<number>(),
		brake: new Set<number>(),
		drift: new Set<number>()
	};
	const rewindPointers = new SvelteSet<number>();

	type ControlKey = keyof typeof pointers;

	function syncState(): void {
		leftActive = analogSteer < -0.1;
		rightActive = analogSteer > 0.1;
		throttleActive = pointers.throttle.size > 0;
		brakeActive = pointers.brake.size > 0;
		driftActive = pointers.drift.size > 0;

		const steer = analogSteer;
		const throttle = throttleActive ? 1 : 0;
		const brake = brakeActive ? 1 : 0;
		const handbrake = driftActive;

		if (steer === 0 && throttle === 0 && brake === 0 && !handbrake) {
			onTouchChange(null);
		} else {
			onTouchChange({ throttle, brake, steer, handbrake });
		}
	}

	function updateSteerFromEvent(event: PointerEvent): void {
		if (!steerPadEl) return;
		const rect = steerPadEl.getBoundingClientRect();
		if (rect.width <= 0) return;
		const norm = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		const clamped = Math.max(-1, Math.min(1, norm));
		analogSteer = Math.abs(clamped) < 0.08 ? 0 : clamped;
		syncState();
	}

	function handleSteerDown(event: PointerEvent): void {
		event.preventDefault();
		if (steerPointerId !== null) return;
		steerPointerId = event.pointerId;
		if (steerPadEl) trySetPointerCapture(steerPadEl, event.pointerId);
		updateSteerFromEvent(event);
	}

	function handleSteerMove(event: PointerEvent): void {
		if (steerPointerId !== event.pointerId) return;
		event.preventDefault();
		updateSteerFromEvent(event);
	}

	function handleSteerUp(event: PointerEvent): void {
		if (steerPointerId !== event.pointerId) return;
		event.preventDefault();
		steerPointerId = null;
		analogSteer = 0;
		syncState();
	}

	function handleDown(key: ControlKey, event: PointerEvent): void {
		event.preventDefault();
		const target = event.currentTarget as HTMLElement;
		trySetPointerCapture(target, event.pointerId);
		pointers[key].add(event.pointerId);
		syncState();
	}

	function handleUp(key: ControlKey, event: PointerEvent): void {
		event.preventDefault();
		pointers[key].delete(event.pointerId);
		syncState();
	}

	function handleRewindDown(event: PointerEvent): void {
		event.preventDefault();
		trySetPointerCapture(event.currentTarget as HTMLElement, event.pointerId);
		rewindPointers.add(event.pointerId);
		rewindActive = rewindPointers.size > 0;
		onRewindChange?.(rewindActive);
	}

	function handleRewindUp(event: PointerEvent): void {
		event.preventDefault();
		rewindPointers.delete(event.pointerId);
		rewindActive = rewindPointers.size > 0;
		onRewindChange?.(rewindActive);
	}

	function handlePulse(event: PointerEvent, action?: () => void): void {
		event.preventDefault();
		action?.();
	}

	$effect(() => {
		return () => {
			onTouchChange(null);
			onRewindChange?.(false);
		};
	});
</script>

<div
	data-testid="touch-controls"
	class="pointer-events-none flex w-full items-end justify-between gap-2 pb-1 select-none"
	style="touch-action: none;"
>
	<!-- Left Steer Cluster + compact utility row -->
	<div class="pointer-events-auto flex flex-col items-start gap-1.5">
		<div class="flex items-center gap-1.5">
			<button
				type="button"
				data-testid="touch-reset"
				aria-label="Reset to Track"
				onpointerdown={(e) => handlePulse(e, onReset)}
				class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2.5 py-1 text-[10px] font-bold tracking-wider text-(--ka-hud-secondary) uppercase backdrop-blur-md active:bg-[#b92b27] active:text-white"
			>
				Rst
			</button>
			{#if mode === 'time-trial'}
				<button
					type="button"
					data-testid="touch-rewind"
					aria-label="Hold to Rewind"
					aria-pressed={rewindActive}
					onpointerdown={handleRewindDown}
					onpointerup={handleRewindUp}
					onpointercancel={handleRewindUp}
					onlostpointercapture={handleRewindUp}
					class={`rounded-lg border px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md transition-colors ${
						rewindActive
							? 'border-[#b92b27] bg-[#b92b27] text-white'
							: 'border-(--ka-hud-border) bg-(--ka-hud-panel) text-(--ka-hud-secondary)'
					}`}
				>
					Rwd
				</button>
			{/if}
		</div>
		<div
			bind:this={steerPadEl}
			role="group"
			aria-label="Steering Pad"
			class="flex items-center gap-2"
			style="touch-action: none;"
			onpointerdown={handleSteerDown}
			onpointermove={handleSteerMove}
			onpointerup={handleSteerUp}
			onpointercancel={handleSteerUp}
			onlostpointercapture={handleSteerUp}
		>
			<button
				type="button"
				data-testid="touch-steer-left"
				aria-label="Steer Left"
				aria-pressed={leftActive}
				class={`pointer-events-none flex h-14 w-14 items-center justify-center rounded-xl border text-lg font-bold backdrop-blur-md transition-colors ${
					leftActive
						? 'border-[#b92b27] bg-[#b92b27] text-white'
						: 'border-(--ka-hud-border) bg-(--ka-hud-panel) text-(--ka-hud-ink)'
				}`}
			>
				◀
			</button>
			<button
				type="button"
				data-testid="touch-steer-right"
				aria-label="Steer Right"
				aria-pressed={rightActive}
				class={`pointer-events-none flex h-14 w-14 items-center justify-center rounded-xl border text-lg font-bold backdrop-blur-md transition-colors ${
					rightActive
						? 'border-[#b92b27] bg-[#b92b27] text-white'
						: 'border-(--ka-hud-border) bg-(--ka-hud-panel) text-(--ka-hud-ink)'
				}`}
			>
				▶
			</button>
		</div>
	</div>

	<!-- Right Pedals Cluster + optional manual shifters -->
	<div class="pointer-events-auto flex flex-col items-end gap-1.5">
		{#if transmission === 'manual'}
			<div class="flex items-center gap-1.5">
				<button
					type="button"
					data-testid="touch-shift-down"
					aria-label="Shift Down"
					onpointerdown={(e) => handlePulse(e, onShiftDown)}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2.5 py-1 font-mono text-[10px] font-bold text-(--ka-hud-ink) uppercase backdrop-blur-md active:bg-[#b92b27] active:text-white"
				>
					Q-
				</button>
				<button
					type="button"
					data-testid="touch-shift-up"
					aria-label="Shift Up"
					onpointerdown={(e) => handlePulse(e, onShiftUp)}
					class="rounded-lg border border-(--ka-hud-border) bg-(--ka-hud-panel) px-2.5 py-1 font-mono text-[10px] font-bold text-(--ka-hud-ink) uppercase backdrop-blur-md active:bg-[#2e7d52] active:text-white"
				>
					E+
				</button>
			</div>
		{/if}
		<div class="flex items-center gap-2">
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
						: 'border-(--ka-hud-border) bg-(--ka-hud-panel) text-(--ka-hud-secondary)'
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
						: 'border-(--ka-hud-border) bg-(--ka-hud-panel) text-(--ka-hud-ink)'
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
						: 'border-(--ka-hud-border) bg-(--ka-hud-panel) text-(--ka-hud-ink)'
				}`}
			>
				Gas
			</button>
		</div>
	</div>
</div>
