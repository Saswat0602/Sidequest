<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		guardGameCallback,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import type { PacmanAudio } from '#lib/games/pacman/audio/arcade-sound.js';
	import type { PacmanSimulation } from '#lib/games/pacman/game/engine.js';
	import { PACMAN_HEIGHT, PACMAN_WIDTH } from '#lib/games/pacman/game/maze.js';
	import type { PacmanMazeId, PacmanThemeId } from '#lib/games/pacman/game/maze-variants.js';
	import type { Direction } from '#lib/games/pacman/game/types.js';
	import { PacmanCanvasRenderer } from '#lib/games/pacman/renderer/maze-cache.js';
	import {
		beginViewportFrame,
		observeCanvasViewport
	} from '#lib/platform/display/canvas-viewport.js';
	import {
		attachPlaySurfaceGuards,
		trySetPointerCapture
	} from '#lib/platform/input/surface-guards.js';
	import { DecayShake2D } from '#lib/platform/juice/effects.js';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { themeState } from '#lib/platform/theme.svelte.js';

	const reportFailure = getContext<RuntimeFailureHandler | undefined>(GAME_RUNTIME_FAILURE);

	interface Props {
		sim: PacmanSimulation;
		active: boolean;
		aiDebug: boolean;
		mazeId: PacmanMazeId;
		themeId: PacmanThemeId;
		audio: PacmanAudio;
		onHudSync: () => void;
		onToggleAi: () => void;
		onAutoPause: () => void;
		onGameOver: () => void;
	}

	let {
		sim,
		active,
		aiDebug,
		mazeId,
		themeId,
		audio,
		onHudSync,
		onToggleAi,
		onAutoPause,
		onGameOver
	}: Props = $props();

	let canvasEl: HTMLCanvasElement;
	let swipePointerId: number | null = null;
	let swipeStartX = 0;
	let swipeStartY = 0;
	let syncLoopFn: (() => void) | null = null;

	const shake = new DecayShake2D();
	const viewportOpts = {
		logicalWidth: PACMAN_WIDTH,
		logicalHeight: PACMAN_HEIGHT,
		letterbox: true
	} as const;

	function mapKeyToDir(code: string): Direction {
		if (code === 'ArrowUp' || code === 'KeyW') return 'UP';
		if (code === 'ArrowDown' || code === 'KeyS') return 'DOWN';
		if (code === 'ArrowLeft' || code === 'KeyA') return 'LEFT';
		if (code === 'ArrowRight' || code === 'KeyD') return 'RIGHT';
		return 'NONE';
	}

	function pollGamepadDirection(): Direction {
		if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
			return 'NONE';
		}
		const pads = navigator.getGamepads();
		for (let i = 0; i < pads.length; i += 1) {
			const pad = pads[i];
			if (!pad || !pad.connected) continue;
			if (pad.buttons[12]?.pressed) return 'UP';
			if (pad.buttons[13]?.pressed) return 'DOWN';
			if (pad.buttons[14]?.pressed) return 'LEFT';
			if (pad.buttons[15]?.pressed) return 'RIGHT';
			const ax = pad.axes[0] ?? 0;
			const ay = pad.axes[1] ?? 0;
			if (Math.abs(ax) > 0.45 || Math.abs(ay) > 0.45) {
				if (Math.abs(ax) > Math.abs(ay)) return ax > 0 ? 'RIGHT' : 'LEFT';
				return ay > 0 ? 'DOWN' : 'UP';
			}
		}
		return 'NONE';
	}

	function handleKeyDown(event: KeyboardEvent): void {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target;
		if (
			target instanceof HTMLElement &&
			(target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
		) {
			return;
		}
		if (
			event.code === 'ArrowUp' ||
			event.code === 'ArrowDown' ||
			event.code === 'ArrowLeft' ||
			event.code === 'ArrowRight' ||
			event.code === 'Space'
		) {
			if (active) event.preventDefault();
		}
		if (!event.repeat && event.code === 'KeyT') {
			onToggleAi();
			return;
		}
		if (!active) return;
		const dir = mapKeyToDir(event.code);
		if (dir !== 'NONE') {
			sim.queueDirection(dir);
		}
	}

	function handlePointerDown(event: PointerEvent): void {
		if (!active || event.button !== 0 || swipePointerId !== null) return;
		swipePointerId = event.pointerId;
		swipeStartX = event.clientX;
		swipeStartY = event.clientY;
		trySetPointerCapture(canvasEl, event.pointerId);
	}

	function handlePointerMove(event: PointerEvent): void {
		if (!active || swipePointerId !== event.pointerId) return;
		const dx = event.clientX - swipeStartX;
		const dy = event.clientY - swipeStartY;
		if (Math.hypot(dx, dy) < 18) return;
		if (Math.abs(dx) > Math.abs(dy)) {
			sim.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
		} else {
			sim.queueDirection(dy > 0 ? 'DOWN' : 'UP');
		}
		swipeStartX = event.clientX;
		swipeStartY = event.clientY;
	}

	function handlePointerEnd(event: PointerEvent): void {
		if (swipePointerId === event.pointerId) {
			swipePointerId = null;
		}
	}

	$effect(() => {
		void active;
		void aiDebug;
		void mazeId;
		void themeId;
		void themeState.mode;
		syncLoopFn?.();
	});

	onMount(() => {
		const ctx = canvasEl.getContext('2d');
		if (!ctx) return;

		const renderer = new PacmanCanvasRenderer();
		const loop = new FixedStepAccumulator();
		const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		let mounted = true;
		let rafId = 0;
		let lastMs = performance.now();
		let hudAtMs = 0;
		let wasActive = false;

		let viewportHandle: ReturnType<typeof observeCanvasViewport> | null = null;
		const stepSim = (dt: number) => sim.step(dt);

		function paintStatic(): void {
			if (!mounted || !viewportHandle) return;
			beginViewportFrame(ctx!, viewportHandle.metrics, 0, 0);
			renderer.render(ctx!, sim, 1, {
				night: themeState.mode === 'night',
				aiDebug,
				dpr: viewportHandle.metrics.dpr,
				themeId,
				mazeId
			});
		}

		function suspendLoop(drawStatic: boolean): void {
			if (rafId !== 0) {
				cancelAnimationFrame(rafId);
				rafId = 0;
			}
			if (wasActive) {
				loop.reset();
				shake.reset();
				swipePointerId = null;
				wasActive = false;
			}
			if (drawStatic && !document.hidden) paintStatic();
		}

		function processEvents(): void {
			const ev = sim.readEvents();
			if (ev.ateDots > 0) audio.playWaka(ev.wakaFlip);
			if (ev.atePowerPellet) audio.playPowerPellet();
			if (ev.ateGhostPts > 0) {
				audio.playGhostEaten();
				shake.trigger(4.5);
			}
			if (ev.ateFruitPts > 0) audio.playFruit();
			if (ev.earnedExtraLife) audio.playExtraLife();
			if (ev.died) {
				audio.playDeath();
				shake.trigger(8);
			}
			audio.syncSiren(ev.activeSiren);
			if (ev.gameOver) {
				audio.stopSiren();
				onGameOver();
			}
		}

		function tick(nowMs: number): void {
			if (!mounted || !active || document.hidden) {
				suspendLoop(true);
				return;
			}
			const frameDt = wasActive ? Math.max(0, (nowMs - lastMs) / 1000) : 0;
			const padDir = pollGamepadDirection();
			if (padDir !== 'NONE') sim.queueDirection(padDir);

			const prevScore = sim.score;
			const prevPhase = sim.phase;
			const prevLives = sim.lives;
			sim.beginFrameEvents();
			const stepRes = loop.advance(frameDt, stepSim);
			processEvents();

			const changed = sim.score !== prevScore || sim.phase !== prevPhase || sim.lives !== prevLives;
			if (changed || nowMs >= hudAtMs) {
				hudAtMs = nowMs + 50;
				onHudSync();
			}

			shake.step(frameDt, platformPrefs.screenShake && !calmQuery.matches);
			if (viewportHandle) {
				beginViewportFrame(ctx!, viewportHandle.metrics, shake.offsetX, shake.offsetY);
				renderer.render(ctx!, sim, stepRes.alpha, {
					night: themeState.mode === 'night',
					aiDebug,
					dpr: viewportHandle.metrics.dpr,
					themeId,
					mazeId
				});
			}

			lastMs = nowMs;
			wasActive = true;
			rafId = mounted && active && !document.hidden ? requestAnimationFrame(guardedTick) : 0;
		}

		const guardedTick = guardGameCallback(tick, reportFailure);
		viewportHandle = observeCanvasViewport(
			canvasEl,
			ctx,
			viewportOpts,
			() => {
				if (!active) paintStatic();
			},
			reportFailure
		);

		syncLoopFn = () => {
			if (!mounted) return;
			if (active && !document.hidden) {
				if (rafId === 0) {
					lastMs = performance.now();
					wasActive = false;
					rafId = requestAnimationFrame(guardedTick);
				}
			} else {
				suspendLoop(true);
			}
		};

		const handleVisibility = (): void => {
			if (document.hidden) {
				swipePointerId = null;
				if (active) onAutoPause();
			}
			syncLoopFn?.();
		};
		const handleBlur = (): void => {
			swipePointerId = null;
			if (active) onAutoPause();
		};

		const detachSurfaceGuards = attachPlaySurfaceGuards(canvasEl);
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('blur', handleBlur);
		document.addEventListener('visibilitychange', handleVisibility);
		syncLoopFn();

		return () => {
			mounted = false;
			syncLoopFn = null;
			detachSurfaceGuards();
			if (rafId !== 0) cancelAnimationFrame(rafId);
			rafId = 0;
			viewportHandle?.dispose();
			viewportHandle = null;
			renderer.dispose();
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('blur', handleBlur);
			document.removeEventListener('visibilitychange', handleVisibility);
		};
	});
</script>

<canvas
	bind:this={canvasEl}
	width={PACMAN_WIDTH}
	height={PACMAN_HEIGHT}
	aria-label="Pac-Man arcade maze"
	onpointerdown={handlePointerDown}
	onpointermove={handlePointerMove}
	onpointerup={handlePointerEnd}
	onpointercancel={handlePointerEnd}
	onlostpointercapture={handlePointerEnd}
	class="block h-full w-full touch-none select-none"
></canvas>
