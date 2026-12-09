<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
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
			if (match.smash(side) && !muted) sound.tone(250, 110, 0.09);
		}
		const side = pointers.get(event.pointerId);
		if (side === undefined && (event.pointerType !== 'mouse' || match.settings.mode === 'duo'))
			return;
		match.pointer[side ?? 0] = ((event.clientY - bounds.top) * COURT_HEIGHT) / bounds.height;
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
			if ((leftSmash || rightSmash) && match.smash(leftSmash ? 0 : 1) && !muted)
				sound.tone(250, 110, 0.09);
		}
		match.axis[0] = Number(keys.has('KeyS')) - Number(keys.has('KeyW'));
		match.axis[1] = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
		if (match.axis[0]) match.pointer[0] = NaN;
		if (match.axis[1]) match.pointer[1] = NaN;
	}

	function visibilityChanged() {
		if (document.hidden) pause();
	}

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) return;
		const loop = new FixedStepAccumulator();
		let frame = 0;
		let last = 0;
		let hudAt = 0;
		let wasPlaying = false;
		const step = (dt: number) => match.step(dt);
		function render(ctx: CanvasRenderingContext2D, time: number) {
			const hits = match.hits;
			const smashHits = match.smashHits;
			const shieldSaves = match.shieldSaves;
			const powerHits = match.powerHits;
			const score = match.pads[0].score + match.pads[1].score;
			if (playing) loop.advance(wasPlaying ? (time - last) / 1000 : 0, step);
			else if (wasPlaying) {
				loop.reset();
				clearInput();
			}
			const pointScored = score !== match.pads[0].score + match.pads[1].score;
			if (!muted) {
				if (pointScored) sound.tone(380, 170, 0.24);
				else if (powerHits !== match.powerHits) sound.tone(310, 920, 0.19);
				else if (shieldSaves !== match.shieldSaves) sound.tone(650, 340, 0.15);
				else if (smashHits !== match.smashHits) sound.tone(230, 100, 0.16, 'sawtooth');
				else if (hits !== match.hits) sound.tone(440 + Math.min(match.rally, 18) * 28, 280, 0.08);
			}
			if (playing && (pointScored || powerHits !== match.powerHits || time >= hudAt)) {
				hudAt = time + 50;
				onchange();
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
