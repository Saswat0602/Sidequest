<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		guardGameCallback,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import {
		beginViewportFrame,
		mapClientToLogical,
		observeCanvasViewport
	} from '#lib/platform/display/canvas-viewport.js';
	import {
		attachPlaySurfaceGuards,
		trySetPointerCapture
	} from '#lib/platform/input/surface-guards.js';
	import { DecayShake2D, HitstopTimer } from '#lib/platform/juice/effects.js';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import { CabinetSound } from '../audio/cabinet-sound.js';
	import { createCourtInputTracker } from '../game/court-input.js';
	import { COURT_HEIGHT, COURT_WIDTH, type Match } from '../game/match.js';
	import { DEFAULT_TABLE_THEME, type TableTheme } from '../progression/state.js';
	import { CourtPose, drawCourt } from '../renderer/court.js';

	const reportFailure = getContext<RuntimeFailureHandler | undefined>(GAME_RUNTIME_FAILURE);

	let {
		match,
		playing,
		muted,
		theme = DEFAULT_TABLE_THEME,
		onchange,
		onpause
	}: {
		match: Match;
		playing: boolean;
		muted: boolean;
		theme?: TableTheme;
		onchange: () => void;
		onpause: () => void;
	} = $props();
	let canvas: HTMLCanvasElement;
	const sound = new CabinetSound();
	const viewportOptions = {
		logicalWidth: COURT_WIDTH,
		logicalHeight: COURT_HEIGHT,
		letterbox: true
	} as const;
	let viewportHandle: ReturnType<typeof observeCanvasViewport> | null = null;
	let syncCourtLoop: (() => void) | null = null;
	const hitstop = new HitstopTimer();
	const shake = new DecayShake2D();
	const { pointers, keys } = createCourtInputTracker();
	const gameKeys = new Set([
		'KeyW',
		'KeyS',
		'ArrowUp',
		'ArrowDown',
		'Space',
		'KeyD',
		'ShiftLeft',
		'Enter',
		'ArrowLeft',
		'KeyP'
	]);

	function point(event: PointerEvent, down = false) {
		if (!playing) return;
		const bounds = canvas.getBoundingClientRect();
		if (down) {
			if (!muted) sound.enable();
			const side =
				match.settings.mode === 'duo' && event.clientX > bounds.left + bounds.width / 2 ? 1 : 0;
			if (!pointers.claim(event.pointerId, side)) return;
			trySetPointerCapture(canvas, event.pointerId);
			if (match.smash(side) && !muted) sound.smash();
		}
		const side = pointers.sideFor(
			event.pointerId,
			event.pointerType === 'mouse' && match.settings.mode !== 'duo'
		);
		if (side === undefined) return;
		if (viewportHandle) {
			match.pointer[side] = mapClientToLogical(
				event.clientX,
				event.clientY,
				bounds,
				viewportHandle.metrics,
				viewportOptions
			).y;
		} else {
			match.pointer[side] = ((event.clientY - bounds.top) * COURT_HEIGHT) / bounds.height;
		}
	}

	function release(event: PointerEvent) {
		const side = pointers.release(event.pointerId);
		if (side !== undefined) match.pointer[side] = NaN;
	}

	function clearInput() {
		keys.clear();
		pointers.clear();
		match.axis.fill(0);
		match.pointer.fill(NaN);
	}

	function pause() {
		clearInput();
		if (playing) onpause();
	}

	function keyboard(event: KeyboardEvent) {
		if (!gameKeys.has(event.code)) return;
		const down = event.type === 'keydown';
		if (!down) keys.delete(event.code);
		if (!playing) return;
		if (
			event.target instanceof HTMLButtonElement &&
			(event.code === 'Enter' || event.code === 'Space')
		)
			return;
		event.preventDefault();
		if (down) keys.add(event.code);
		if (down && !event.repeat) {
			if (!muted) sound.enable();
			if (event.code === 'KeyP') {
				pause();
				return;
			}
			const leftSmash =
				event.code === 'Space' || event.code === 'KeyD' || event.code === 'ShiftLeft';
			const rightSmash =
				match.settings.mode === 'duo' && (event.code === 'Enter' || event.code === 'ArrowLeft');
			if ((leftSmash || rightSmash) && match.smash(leftSmash ? 0 : 1) && !muted) sound.smash();
		}
		match.axis[0] = Number(keys.has('KeyS')) - Number(keys.has('KeyW'));
		match.axis[1] = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
		if (match.axis[0]) match.pointer[0] = NaN;
		if (match.axis[1]) match.pointer[1] = NaN;
	}

	function visibilityChanged() {
		if (document.hidden) pause();
		syncCourtLoop?.();
	}

	$effect(() => {
		sound.setMuted(muted);
	});

	$effect(() => {
		if (!playing) clearInput();
		void themeState.mode;
		void theme;
		syncCourtLoop?.();
	});

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) return;
		viewportHandle = observeCanvasViewport(
			canvas,
			context,
			viewportOptions,
			undefined,
			reportFailure
		);
		sound.setMuted(muted);
		const loop = new FixedStepAccumulator();
		let active = true;
		let frame = 0;
		let last = performance.now();
		let hudAt = 0;
		let wasPlaying = false;
		const previous = new CourtPose(match);
		const pose = new CourtPose(match);
		const step = (dt: number) => {
			previous.capture(match);
			match.step(dt);
		};

		function paintStaticCourt(): void {
			if (!active) return;
			if (viewportHandle) {
				beginViewportFrame(context!, viewportHandle.metrics, 0, 0);
			}
			pose.capture(match);
			drawCourt(context!, match, themeState.mode === 'night', pose, theme);
		}

		function suspendLoop(paintStatic: boolean): void {
			if (frame !== 0) {
				cancelAnimationFrame(frame);
				frame = 0;
			}
			if (wasPlaying) {
				loop.reset();
				hitstop.reset();
				shake.reset();
				pose.resetPose(match);
				clearInput();
				wasPlaying = false;
			}
			if (paintStatic && !(typeof document !== 'undefined' && document.hidden)) {
				paintStaticCourt();
			}
		}

		function render(ctx: CanvasRenderingContext2D, time: number): void {
			if (!active || !playing || (typeof document !== 'undefined' && document.hidden)) {
				suspendLoop(true);
				return;
			}
			const frameDt = wasPlaying ? Math.max(0, (time - last) / 1000) : 0;
			const hits = match.hits;
			const smashHits = match.smashHits;
			const shieldSaves = match.shieldSaves;
			const powerHits = match.powerHits;
			const score = match.pads[0].score + match.pads[1].score;
			const prevLeftScore = match.pads[0].score;
			if (!hitstop.consume(frameDt)) {
				const { alpha } = loop.advance(frameDt, step);
				pose.interpolate(previous, match, alpha);
			}
			const smashed = smashHits !== match.smashHits;
			const saved = shieldSaves !== match.shieldSaves;
			const hit = hits !== match.hits;
			const pointScored = score !== match.pads[0].score + match.pads[1].score;
			if (hit) {
				pose.triggerRecoil(match.lastHitSide, smashed);
				pose.spawnSparks(
					match.lastHitX,
					match.lastHitY,
					match.lastHitSide === 0 ? 1 : -1,
					smashed ? 10 : 6,
					smashed ? 1 : 0
				);
			}
			if (saved) {
				pose.spawnSparks(
					match.lastShieldSide === 0 ? 14 : 986,
					match.lastShieldY,
					match.lastShieldSide === 0 ? 1 : -1,
					9,
					2
				);
			}
			if (pointScored) {
				hitstop.trigger(0.045);
				shake.trigger(8);
			} else if (smashed || saved) {
				hitstop.trigger(0.032);
				shake.trigger(5);
			}
			if (!muted) {
				if (pointScored) sound.scorePoint(match.pads[0].score > prevLeftScore);
				else if (powerHits !== match.powerHits) sound.powerPickup();
				else if (saved) sound.shieldSave();
				else if (smashed) sound.smash();
				else if (hit) sound.hitPaddle(match.rally);
			}
			if (pointScored || powerHits !== match.powerHits || time >= hudAt) {
				hudAt = time + 50;
				onchange();
			}
			pose.stepEffects(frameDt);
			shake.step(frameDt, platformPrefs.screenShake);
			if (viewportHandle) {
				beginViewportFrame(ctx, viewportHandle.metrics, shake.offsetX, shake.offsetY);
			}
			drawCourt(ctx, match, themeState.mode === 'night', pose, theme);
			last = time;
			wasPlaying = true;
			frame = active && playing && !document.hidden ? requestAnimationFrame(tick) : 0;
		}

		const tick = guardGameCallback((time: number) => render(context, time), reportFailure);
		syncCourtLoop = () => {
			if (!active) return;
			if (playing && !(typeof document !== 'undefined' && document.hidden)) {
				if (frame === 0) {
					last = performance.now();
					wasPlaying = false;
					pose.resetPose(match);
					previous.capture(match);
					frame = requestAnimationFrame(tick);
				}
			} else {
				suspendLoop(true);
			}
		};

		const detachSurfaceGuards = attachPlaySurfaceGuards(canvas);
		window.addEventListener('keydown', keyboard);
		window.addEventListener('keyup', keyboard);
		window.addEventListener('blur', pause);
		document.addEventListener('visibilitychange', visibilityChanged);
		syncCourtLoop();
		return () => {
			active = false;
			syncCourtLoop = null;
			detachSurfaceGuards();
			if (frame !== 0) cancelAnimationFrame(frame);
			frame = 0;
			viewportHandle?.dispose();
			viewportHandle = null;
			window.removeEventListener('keydown', keyboard);
			window.removeEventListener('keyup', keyboard);
			window.removeEventListener('blur', pause);
			document.removeEventListener('visibilitychange', visibilityChanged);
			sound.dispose();
		};
	});
</script>

<canvas
	bind:this={canvas}
	width={COURT_WIDTH}
	height={COURT_HEIGHT}
	aria-label="Ping Pong court"
	onpointerdown={(event) => point(event, true)}
	onpointermove={(event) => point(event)}
	onpointerup={release}
	onpointercancel={release}
	onlostpointercapture={release}
></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
</style>
