<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import {
		beginViewportFrame,
		mapClientToLogical,
		observeCanvasViewport
	} from '#lib/platform/display/canvas-viewport.js';
	import { DecayShake2D, HitstopTimer } from '#lib/platform/juice/effects.js';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';
	import { themeState } from '#lib/platform/theme.svelte.js';
	import { CabinetSound } from '../audio/cabinet-sound.js';
	import { COURT_HEIGHT, COURT_WIDTH, type Match } from '../game/match.js';
	import { drawCourt } from '../renderer/court.js';

	let {
		match,
		playing,
		muted,
		onchange,
		onpause
	}: {
		match: Match;
		playing: boolean;
		muted: boolean;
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
	const hitstop = new HitstopTimer();
	const shake = new DecayShake2D();
	const pointers = new SvelteMap<number, number>();
	const keys = new SvelteSet<string>();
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
		'Escape',
		'KeyP'
	]);

	function point(event: PointerEvent, down = false) {
		if (!playing) return;
		const bounds = canvas.getBoundingClientRect();
		if (down) {
			if (!muted) sound.enable();
			const side =
				match.settings.mode === 'duo' && event.clientX > bounds.left + bounds.width / 2 ? 1 : 0;
			pointers.set(event.pointerId, side);
			canvas.setPointerCapture(event.pointerId);
			if (match.smash(side) && !muted) sound.smash();
		}
		const side = pointers.get(event.pointerId);
		if (side === undefined && (event.pointerType !== 'mouse' || match.settings.mode === 'duo'))
			return;
		if (viewportHandle) {
			match.pointer[side ?? 0] = mapClientToLogical(
				event.clientX,
				event.clientY,
				bounds,
				viewportHandle.metrics,
				viewportOptions
			).y;
		} else {
			match.pointer[side ?? 0] = ((event.clientY - bounds.top) * COURT_HEIGHT) / bounds.height;
		}
	}

	function release(event: PointerEvent) {
		const side = pointers.get(event.pointerId);
		pointers.delete(event.pointerId);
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
			if (event.code === 'Escape' || event.code === 'KeyP') {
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
	}

	$effect(() => {
		sound.setMuted(muted);
	});

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) return;
		sound.setMuted(muted);
		viewportHandle = observeCanvasViewport(canvas, context, viewportOptions);
		const loop = new FixedStepAccumulator();
		let frame = 0;
		let last = 0;
		let hudAt = 0;
		let wasPlaying = false;
		const step = (dt: number) => match.step(dt);
		function render(ctx: CanvasRenderingContext2D, time: number) {
			const frameDt = wasPlaying ? Math.max(0, (time - last) / 1000) : 0;
			const hits = match.hits;
			const smashHits = match.smashHits;
			const shieldSaves = match.shieldSaves;
			const powerHits = match.powerHits;
			const score = match.pads[0].score + match.pads[1].score;
			const prevLeftScore = match.pads[0].score;
			if (playing) {
				if (!hitstop.consume(frameDt)) {
					loop.advance(frameDt, step);
				}
			} else if (wasPlaying) {
				loop.reset();
				hitstop.reset();
				shake.reset();
				clearInput();
			}
			const pointScored = score !== match.pads[0].score + match.pads[1].score;
			if (pointScored) {
				hitstop.trigger(0.045);
				shake.trigger(8);
			} else if (smashHits !== match.smashHits || shieldSaves !== match.shieldSaves) {
				hitstop.trigger(0.032);
				shake.trigger(5);
			}
			if (!muted) {
				if (pointScored) sound.scorePoint(match.pads[0].score > prevLeftScore);
				else if (powerHits !== match.powerHits) sound.powerPickup();
				else if (shieldSaves !== match.shieldSaves) sound.shieldSave();
				else if (smashHits !== match.smashHits) sound.smash();
				else if (hits !== match.hits) sound.hitPaddle(match.rally);
			}
			if (playing && (pointScored || powerHits !== match.powerHits || time >= hudAt)) {
				hudAt = time + 50;
				onchange();
			}
			shake.step(frameDt, platformPrefs.screenShake);
			if (viewportHandle) {
				beginViewportFrame(ctx, viewportHandle.metrics, shake.offsetX, shake.offsetY);
			}
			drawCourt(ctx, match, themeState.mode === 'night');
			last = time;
			wasPlaying = playing;
			frame = requestAnimationFrame(tick);
		}
		const tick = (time: number) => render(context, time);
		window.addEventListener('keydown', keyboard);
		window.addEventListener('keyup', keyboard);
		window.addEventListener('blur', pause);
		document.addEventListener('visibilitychange', visibilityChanged);
		frame = requestAnimationFrame(tick);
		return () => {
			cancelAnimationFrame(frame);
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
	}
</style>
