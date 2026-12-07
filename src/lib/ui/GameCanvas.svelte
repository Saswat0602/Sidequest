<script lang="ts">
	import { FixedStepAccumulator } from '#lib/game/loop.js';
	import { FreeDriveSession, type TelemetrySnapshot } from '#lib/game/session.js';
	import { createInputController } from '#lib/input/controller.js';
	import { createEmptyInputFrame } from '#lib/input/types.js';
	import { ChaseCameraRig } from '#lib/renderer/camera.js';
	import { createCarMesh } from '#lib/renderer/car-mesh.js';
	import { createViewport } from '#lib/renderer/viewport.js';
	import { CLUB_CIRCUIT } from '#lib/track/circuits/club-circuit.js';
	import type { TrackDefinition } from '#lib/track/types.js';

	interface Props {
		track?: TrackDefinition;
		onTelemetry?: (snapshot: TelemetrySnapshot) => void;
	}

	let { track = CLUB_CIRCUIT, onTelemetry }: Props = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let initError = $state<string | null>(null);

	$effect(() => {
		if (!canvasEl) return;

		let rafId = 0;
		let active = true;
		let viewport: ReturnType<typeof createViewport> | null = null;

		try {
			viewport = createViewport(canvasEl);
		} catch (err) {
			initError = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D viewport.';
			return;
		}

		const session = new FreeDriveSession(track);
		viewport.mountTrack(session.trackIndex, track);

		const carMesh = createCarMesh('#ef4444');
		carMesh.updateFromState(session.vehicle);
		viewport.scene.add(carMesh.group);

		const cameraRig = new ChaseCameraRig();
		cameraRig.snapToVehicle(viewport.camera, session.vehicle);

		const inputController = createInputController(window);
		const accumulator = new FixedStepAccumulator();
		const telemetryScratch: TelemetrySnapshot = {
			speedKmh: 0,
			gear: 1,
			rpmNormalized: 0,
			surface: 'asphalt',
			onKerb: false,
			hitBarrier: false
		};
		const stepInput = createEmptyInputFrame();

		let lastTimeMs = performance.now();
		let hudTimer = 0;

		const frame = (nowMs: number): void => {
			if (!active || !viewport) return;
			const deltaSeconds = Math.min(0.1, Math.max(0, (nowMs - lastTimeMs) / 1000));
			lastTimeMs = nowMs;

			const frameInput = inputController.poll(deltaSeconds);
			stepInput.throttle = frameInput.throttle;
			stepInput.brake = frameInput.brake;
			stepInput.steer = frameInput.steer;
			stepInput.handbrake = frameInput.handbrake;
			stepInput.resetPressed = frameInput.resetPressed;
			stepInput.pausePressed = frameInput.pausePressed;
			stepInput.cameraPressed = frameInput.cameraPressed;

			accumulator.advance(deltaSeconds, (dt) => {
				session.step(dt, stepInput);
				// Edge-triggered actions apply once on the first fixed substep
				stepInput.resetPressed = false;
				stepInput.pausePressed = false;
				stepInput.cameraPressed = false;
			});

			carMesh.updateFromState(session.vehicle);
			cameraRig.update(viewport.camera, session.vehicle, deltaSeconds);
			viewport.render();

			hudTimer += deltaSeconds;
			if (onTelemetry && hudTimer >= 0.05) {
				hudTimer = 0;
				onTelemetry(session.readTelemetry(telemetryScratch));
			}

			rafId = requestAnimationFrame(frame);
		};

		if (onTelemetry) {
			onTelemetry(session.readTelemetry(telemetryScratch));
		}
		viewport.render();
		rafId = requestAnimationFrame(frame);

		return () => {
			active = false;
			cancelAnimationFrame(rafId);
			inputController.dispose();
			viewport?.scene.remove(carMesh.group);
			carMesh.dispose();
			viewport?.dispose();
		};
	});
</script>

<div class="relative h-dvh w-dvw overflow-hidden bg-slate-950 select-none">
	<canvas bind:this={canvasEl} class="block h-full w-full" aria-label="Kerb Racing 3D Viewport"
	></canvas>

	{#if initError}
		<div
			role="alert"
			class="absolute inset-0 flex items-center justify-center bg-slate-950/90 p-6 text-center text-slate-100"
		>
			<div class="max-w-md rounded-xl border border-red-500/40 bg-slate-900 p-6 shadow-2xl">
				<h2 class="text-lg font-semibold text-red-400">WebGL Unavailable</h2>
				<p class="mt-2 text-sm text-slate-300">{initError}</p>
			</div>
		</div>
	{/if}
</div>
