<script lang="ts">
	import { createSoundEngine } from '#lib/audio/sound-engine.js';
	import type { AudioTelemetry } from '#lib/audio/types.js';
	import type { GameCanvasControls, HudState } from '#lib/game/hud-state.svelte.js';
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
		hud: HudState;
		onControlsReady?: (controls: GameCanvasControls) => void;
	}

	let { track = CLUB_CIRCUIT, hud, onControlsReady }: Props = $props();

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
		const soundEngine = createSoundEngine();
		const accumulator = new FixedStepAccumulator();

		const telemetryScratch: TelemetrySnapshot = {
			speedKmh: 0,
			speedMps: 0,
			gear: 1,
			rpmNormalized: 0,
			throttle: 0,
			slipAngle: 0,
			surface: 'asphalt',
			onKerb: false,
			hitBarrier: false,
			lap: 1,
			currentLapTime: 0,
			bestLapTime: null,
			lastLapTime: null,
			liveDelta: null,
			currentSector: 1,
			trackS: 0,
			playerX: 0,
			playerZ: 0,
			paused: false
		};
		const audioScratch: AudioTelemetry = {
			speedMps: 0,
			rpmNormalized: 0,
			gear: 1,
			throttle: 0,
			slipAngle: 0,
			surface: 'asphalt',
			hitBarrierEdge: false,
			paused: false
		};
		const stepInput = createEmptyInputFrame();

		const syncHudNow = (dt = 0): void => {
			hud.syncFromTelemetry(session.readTelemetry(telemetryScratch), dt);
		};

		const controls: GameCanvasControls = {
			togglePause: () => {
				session.togglePause();
				syncHudNow(0);
			},
			restart: () => {
				session.restart(true);
				accumulator.reset();
				carMesh.updateFromState(session.vehicle);
				cameraRig.snapToVehicle(viewport.camera, session.vehicle);
				hud.clearBanner();
				syncHudNow(0);
			},
			toggleMute: () => {
				soundEngine.unlock();
				const nextMuted = !soundEngine.isMuted();
				soundEngine.setMuted(nextMuted);
				hud.muted = nextMuted;
			}
		};
		onControlsReady?.(controls);

		const handleGestureUnlock = (): void => {
			soundEngine.unlock();
		};
		window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
		window.addEventListener('keydown', handleGestureUnlock, { passive: true });

		let lastTimeMs = performance.now();
		let hudTimer = 0;

		const frame = (nowMs: number): void => {
			if (!active || !viewport) return;
			const deltaSeconds = Math.min(0.1, Math.max(0, (nowMs - lastTimeMs) / 1000));
			lastTimeMs = nowMs;

			const frameInput = inputController.poll(deltaSeconds);
			if (frameInput.pausePressed) {
				controls.togglePause();
			}
			if (frameInput.mutePressed) {
				controls.toggleMute();
			}

			stepInput.throttle = frameInput.throttle;
			stepInput.brake = frameInput.brake;
			stepInput.steer = frameInput.steer;
			stepInput.handbrake = frameInput.handbrake;
			stepInput.resetPressed = frameInput.resetPressed;
			stepInput.pausePressed = false;
			stepInput.cameraPressed = frameInput.cameraPressed;
			stepInput.mutePressed = false;

			let hitBarrierEdge = false;
			accumulator.advance(deltaSeconds, (dt) => {
				const events = session.step(dt, stepInput);
				if (events.hitBarrierEdge) hitBarrierEdge = true;

				if (events.completedLapTime !== null) {
					hud.applyStepEvents(events);
					soundEngine.playCue(events.isNewBestLap ? 'best_lap' : 'lap');
					syncHudNow(0);
				} else if (events.completedSector !== null) {
					hud.applyStepEvents(events);
					soundEngine.playCue('sector');
				}

				stepInput.resetPressed = false;
				stepInput.cameraPressed = false;
			});

			carMesh.updateFromState(session.vehicle);
			cameraRig.update(viewport.camera, session.vehicle, deltaSeconds);
			viewport.render();

			audioScratch.speedMps = session.vehicle.speed;
			audioScratch.rpmNormalized = Math.max(
				0,
				Math.min(1, (session.vehicle.rpm - 2200) / (8800 - 2200))
			);
			audioScratch.gear = session.vehicle.gear;
			audioScratch.throttle = session.vehicle.throttleApplied;
			audioScratch.slipAngle = session.vehicle.slipAngle;
			audioScratch.surface = session.vehicle.surface;
			audioScratch.hitBarrierEdge = hitBarrierEdge;
			audioScratch.paused = session.paused;
			soundEngine.update(audioScratch);

			hudTimer += deltaSeconds;
			if (hudTimer >= 0.05) {
				syncHudNow(hudTimer);
				hudTimer = 0;
			}

			rafId = requestAnimationFrame(frame);
		};

		syncHudNow(0);
		viewport.render();
		rafId = requestAnimationFrame(frame);

		return () => {
			active = false;
			cancelAnimationFrame(rafId);
			window.removeEventListener('pointerdown', handleGestureUnlock);
			window.removeEventListener('keydown', handleGestureUnlock);
			soundEngine.dispose();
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
