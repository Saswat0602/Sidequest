<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		guardGameCallback,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import {
		beginViewportFrame,
		observeCanvasViewport
	} from '#lib/platform/display/canvas-viewport.js';
	import {
		attachPlaySurfaceGuards,
		trySetPointerCapture
	} from '#lib/platform/input/surface-guards.js';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import type { RhythmAudio } from '../audio/rhythm.js';
	import type { DashRun } from '../game/run.js';
	import type { StageId } from '../game/stages.js';
	import { drawField, FieldView } from '../renderer/field.js';

	const ADVANCED_STAGE_IDS: ReadonlySet<StageId> = new Set([
		'gravity-shift',
		'phase-shift',
		'iron-tempo',
		'hyper-grid'
	]);

	const reportFailure = getContext<RuntimeFailureHandler | undefined>(GAME_RUNTIME_FAILURE);

	let {
		run,
		best,
		checkpointX = -Infinity,
		running,
		color,
		audio,
		onupdate,
		onend,
		onretry,
		onpause
	}: {
		run: DashRun;
		best: number;
		checkpointX?: number;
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
	let syncPlayfieldLoop: (() => void) | null = null;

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
		if (event.code === 'KeyP') {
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
		trySetPointerCapture(canvas, event.pointerId);
		activePointer = event.pointerId;
		run.press();
	}

	function pointerUp(event: PointerEvent) {
		if (activePointer !== event.pointerId) return;
		activePointer = null;
		if (activeKey === null) run.release();
	}

	$effect(() => {
		void running;
		void themeState.mode;
		syncPlayfieldLoop?.();
	});

	onMount(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		let active = true;
		let frame = 0,
			last = performance.now(),
			hudTime = 0,
			retryWait = 0;
		let wasRunning = false;
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
		const isAdvancedStage = ADVANCED_STAGE_IDS.has(run.stage.id);
		const loop = new FixedStepAccumulator();
		const view = new FieldView(run, best, checkpointX);
		let viewportHandle: ReturnType<typeof observeCanvasViewport> | null = null;

		function drawStaticFrame(): void {
			if (!active || !viewportHandle) return;
			const { cssWidth, cssHeight } = viewportHandle.metrics;
			if (!cssWidth || !cssHeight) return;
			beginViewportFrame(ctx!, viewportHandle.metrics);
			view.interpolate(run, 1);
			drawField(
				ctx!,
				run,
				view,
				cssWidth,
				cssHeight,
				color,
				themeState.mode === 'night',
				calm.matches
			);
		}

		function suspendLoop(paintStatic: boolean): void {
			if (frame !== 0) {
				cancelAnimationFrame(frame);
				frame = 0;
			}
			if (wasRunning) {
				loop.reset();
				clearInput();
				wasRunning = false;
			}
			if (paintStatic && !(typeof document !== 'undefined' && document.hidden)) {
				drawStaticFrame();
			}
		}

		const visibility = () => {
			if (document.hidden) pause();
			syncPlayfieldLoop?.();
		};
		const handleMotionChange = () => {
			if (!running) drawStaticFrame();
		};
		viewportHandle = observeCanvasViewport(
			canvas,
			ctx,
			{ logicalWidth: 960, logicalHeight: 540, matchCssSize: true },
			() => {
				if (!running) drawStaticFrame();
			},
			reportFailure
		);
		function step(dt: number) {
			if (run.status === 'crashed') {
				retryWait += dt;
				view.effects.step(run, dt, false, calm.matches);
				return;
			}
			if (run.status !== 'running') return;
			view.capture(run);
			const grounded = run.grounded;
			run.step(dt);
			view.effects.step(run, dt, !grounded && run.grounded, calm.matches);
			if (run.effect) audio.effect(run.effect);
			if (run.status === 'running') audio.beat(run.elapsed, run.stage.bpm, isAdvancedStage);
			else {
				clearInput();
				onend();
			}
		}
		function paint(context: CanvasRenderingContext2D, time: number) {
			if (!active || !running || (typeof document !== 'undefined' && document.hidden)) {
				suspendLoop(true);
				return;
			}
			const { alpha } = loop.advance(wasRunning ? (time - last) / 1000 : 0, step);
			if (retryWait >= 0.22) {
				retryWait = 0;
				frame = 0;
				onretry();
				return;
			}
			const metrics = viewportHandle?.metrics;
			if (metrics && metrics.cssWidth && metrics.cssHeight) {
				beginViewportFrame(context, metrics);
				view.interpolate(run, alpha);
				drawField(
					context,
					run,
					view,
					metrics.cssWidth,
					metrics.cssHeight,
					color,
					themeState.mode === 'night',
					calm.matches
				);
			}
			if (time - hudTime > 50 && running) {
				hudTime = time;
				onupdate();
			}
			last = time;
			wasRunning = true;
			frame = active && running && !document.hidden ? requestAnimationFrame(tick) : 0;
		}
		const tick = guardGameCallback((time: number) => paint(ctx, time), reportFailure);
		syncPlayfieldLoop = () => {
			if (!active) return;
			if (running && !(typeof document !== 'undefined' && document.hidden)) {
				if (frame === 0) {
					last = performance.now();
					wasRunning = false;
					view.capture(run);
					frame = requestAnimationFrame(tick);
				}
			} else {
				suspendLoop(true);
			}
		};
		const detachSurfaceGuards = attachPlaySurfaceGuards(canvas);
		calm.addEventListener('change', handleMotionChange);
		window.addEventListener('keydown', keyboard);
		window.addEventListener('keyup', keyboard);
		window.addEventListener('blur', pause);
		document.addEventListener('visibilitychange', visibility);
		syncPlayfieldLoop();
		return () => {
			active = false;
			syncPlayfieldLoop = null;
			detachSurfaceGuards();
			viewportHandle?.dispose();
			viewportHandle = null;
			if (frame !== 0) cancelAnimationFrame(frame);
			frame = 0;
			calm.removeEventListener('change', handleMotionChange);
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
		user-select: none;
		-webkit-user-select: none;
	}
</style>
