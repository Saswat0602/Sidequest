<script lang="ts">
	import { type GameCanvasControls, HudState } from '#lib/game/hud-state.svelte.js';
	import { CLUB_CIRCUIT } from '#lib/track/circuits/club-circuit.js';
	import GameCanvas from '#lib/ui/GameCanvas.svelte';
	import PauseModal from '#lib/ui/PauseModal.svelte';
	import RaceHud from '#lib/ui/RaceHud.svelte';

	const hud = new HudState();
	let canvasControls: GameCanvasControls | null = null;

	function handleControlsReady(controls: GameCanvasControls): void {
		canvasControls = controls;
	}
</script>

<svelte:head>
	<title>Kerb Racing — {CLUB_CIRCUIT.name}</title>
</svelte:head>

<main class="relative h-dvh w-dvw overflow-hidden">
	<GameCanvas track={CLUB_CIRCUIT} {hud} onControlsReady={handleControlsReady} />

	<RaceHud
		track={CLUB_CIRCUIT}
		{hud}
		onTogglePause={() => canvasControls?.togglePause()}
		onToggleMute={() => canvasControls?.toggleMute()}
	/>

	{#if hud.paused}
		<PauseModal
			muted={hud.muted}
			onResume={() => canvasControls?.togglePause()}
			onRestart={() => canvasControls?.restart()}
			onToggleMute={() => canvasControls?.toggleMute()}
		/>
	{/if}
</main>
