<script lang="ts">
	import { onMount } from 'svelte';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import type { RhythmAudio } from '../audio/rhythm.js';
	import type { DashRun } from '../game/run.js';
	import { drawField } from '../renderer/field.js';

	let {
		run,
		running,
		color,
		audio,
		onupdate,
		onend,
		onretry,
		onpause
	}: {
		run: DashRun;
		running: boolean;
		color: string;
		audio: RhythmAudio;
		onupdate: () => void;
		onend: () => void;
		onretry: () => void;
		onpause: () => void;
	} = $props();

	let canvas: HTMLCanvasElement;
	const jumpKeys = ['Space', 'KeyW', 'ArrowUp'];
	let activeKey: string | null = null;
	let activePointer: number | null = null;

	function clearInput() {
		activeKey = null;
		activePointer = null;
		run.release();
	}

	function pause() {
		clearInput();
		if (running) onpause();
	}

	function keyboard(event: KeyboardEvent) {
		const down = event.type === 'keydown';
		if (!down && event.code === activeKey) {
			activeKey = null;
			if (activePointer === null) run.release();
		}
		if (!running || !down || event.repeat) return;
		if (event.code === 'Escape' || event.code === 'KeyP') {
			pause();
			return;
		}
		if (event.code === 'KeyR') {
			onretry();
			return;
		}
		if (!jumpKeys.includes(event.code) || event.target instanceof HTMLButtonElement) return;
		event.preventDefault();
		activeKey = event.code;
		run.press();
	}

	function pointerDown(event: PointerEvent) {
		if (!running || activePointer !== null || event.button !== 0) return;
		event.preventDefault();
		canvas.setPointerCapture(event.pointerId);
		activePointer = event.pointerId;
		run.press();
	}

	function pointerUp(event: PointerEvent) {
		if (activePointer !== event.pointerId) return;
		activePointer = null;
		if (activeKey === null) run.release();
	}

	onMount(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		let width = 0,
			height = 0,
			frame = 0,
			last = 0,
			hudTime = 0,
			retryWait = 0;
		let wasRunning = false;
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
		const loop = new FixedStepAccumulator();
		const visibility = () => {
			if (document.hidden) pause();
		};
		const resize = new ResizeObserver(([entry]) => {
			width = entry.contentRect.width;
			height = entry.contentRect.height;
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		});
		function step(dt: number) {
			if (run.status === 'crashed') {
				retryWait += dt;
				return;
			}
			if (run.status !== 'running') return;
			run.step(dt);
			if (run.effect) audio.effect(run.effect);
			if (run.status === 'running')
				audio.beat(run.elapsed, run.stage.bpm, run.stage.id === 'gravity-shift');
			else {
				clearInput();
				onend();
			}
		}
		function paint(context: CanvasRenderingContext2D, time: number) {
			if (running) loop.advance(wasRunning ? (time - last) / 1000 : 0, step);
			else if (wasRunning) {
				loop.reset();
				clearInput();
			}
			if (retryWait >= 0.58) {
				onretry();
				return;
			}
			if (width && height)
				drawField(context, run, width, height, color, themeState.mode === 'night', calm.matches);
			if (time - hudTime > 50 && running) {
				hudTime = time;
				onupdate();
			}
			last = time;
			wasRunning = running;
			frame = requestAnimationFrame(tick);
		}
		const tick = (time: number) => paint(ctx, time);
		resize.observe(canvas);
		window.addEventListener('keydown', keyboard);
		window.addEventListener('keyup', keyboard);
		window.addEventListener('blur', pause);
		document.addEventListener('visibilitychange', visibility);
		frame = requestAnimationFrame(tick);
		return () => {
			resize.disconnect();
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', keyboard);
			window.removeEventListener('keyup', keyboard);
			window.removeEventListener('blur', pause);
			document.removeEventListener('visibilitychange', visibility);
		};
	});
</script>

<canvas
	bind:this={canvas}
	aria-label="Neon Dash playfield"
	onpointerdown={pointerDown}
	onpointerup={pointerUp}
	onpointercancel={pointerUp}
	onlostpointercapture={pointerUp}
></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		height: clamp(15rem, 52svh, 36rem);
		touch-action: none;
	}
</style>
