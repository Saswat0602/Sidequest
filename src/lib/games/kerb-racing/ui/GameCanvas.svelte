<script lang="ts">
	import {
		createSoundEngine,
		type SoundEngineHandle
	} from '#lib/games/kerb-racing/audio/sound-engine.js';
	import type { AudioTelemetry } from '#lib/games/kerb-racing/audio/types.js';
	import type {
		AppPhase,
		GameCanvasControls,
		HudState,
		SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import { FixedStepAccumulator } from '#lib/platform/loop.js';
	import { FreeDriveSession, type TelemetrySnapshot } from '#lib/games/kerb-racing/game/session.js';
	import { createInputController } from '#lib/platform/input/controller.js';
	import { createEmptyInputFrame } from '#lib/platform/input/types.js';
	import {
		DEFAULT_VEHICLE_TUNING,
		type VehicleTuning
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import type { TrackAtmosphereMode } from '#lib/games/kerb-racing/progression/types.js';
	import { ChaseCameraRig } from '#lib/games/kerb-racing/renderer/camera.js';
	import { type CarMeshHandle, createCarMesh } from '#lib/games/kerb-racing/renderer/car-mesh.js';
	import { createViewport, type ViewportHandle } from '#lib/games/kerb-racing/renderer/viewport.js';
	import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

	interface Props {
		track?: TrackDefinition;
		liveryHex?: string;
		tuning?: VehicleTuning;
		atmosphere?: TrackAtmosphereMode;
		phase?: AppPhase;
		muted?: boolean;
		hud: HudState;
		onLapComplete?: (lapTimeSeconds: number) => void;
		onSessionFinish?: (summary: SessionResultSummary) => void;
		onPauseToggle?: () => void;
		onMuteToggle?: () => void;
		onControlsReady?: (controls: GameCanvasControls) => void;
	}

	let {
		track = CLUB_CIRCUIT,
		liveryHex = '#b92b27',
		tuning = DEFAULT_VEHICLE_TUNING,
		atmosphere = 'auto',
		phase = 'racing',
		muted = false,
		hud,
		onLapComplete,
		onSessionFinish,
		onPauseToggle,
		onMuteToggle,
		onControlsReady
	}: Props = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let initError = $state<string | null>(null);

	let viewportRef: ViewportHandle | null = null;
	let sessionRef: FreeDriveSession | null = null;
	let carMeshRef: CarMeshHandle | null = null;
	let soundRef: SoundEngineHandle | null = null;
	let activeTrackId = '';
	let activeLiveryHex = '';

	const cameraRig = new ChaseCameraRig();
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
		targetLaps: 3,
		currentLapTime: 0,
		bestLapTime: null,
		lastLapTime: null,
		liveDelta: null,
		currentSector: 1,
		trackS: 0,
		playerX: 0,
		playerZ: 0,
		paused: false,
		completedLapsCount: 0
	};

	const audioScratch: AudioTelemetry = {
		speedMps: 0,
		rpmNormalized: 0,
		gear: 1,
		throttle: 0,
		slipAngle: 0,
		surface: 'asphalt',
		hitBarrierEdge: false,
		paused: true
	};

	function syncHudNow(dt = 0): void {
		if (!sessionRef) return;
		hud.syncFromTelemetry(sessionRef.readTelemetry(telemetryScratch), dt);
		hud.paused = phase === 'paused';
		hud.muted = muted;
	}

	function buildSummary(session: FreeDriveSession): SessionResultSummary {
		const lapTimes = [...session.lapTimes];
		const bestLapSeconds = lapTimes.length > 0 ? Math.min(...lapTimes) : null;
		const totalTimeSeconds = lapTimes.reduce((sum, t) => sum + t, 0);
		return {
			trackId: session.definition.id,
			lapTimes,
			bestLapSeconds,
			totalTimeSeconds
		};
	}

	// Primary WebGL & RAF host lifecycle (created once on canvas mount)
	$effect(() => {
		if (!canvasEl) return;

		let rafId = 0;
		let active = true;

		try {
			viewportRef = createViewport(canvasEl);
		} catch (err) {
			initError = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D viewport.';
			return;
		}

		const inputController = createInputController(window);
		soundRef = createSoundEngine();
		soundRef.setMuted(muted);

		const stepInput = createEmptyInputFrame();

		const controls: GameCanvasControls = {
			togglePause: () => {
				onPauseToggle?.();
			},
			restart: () => {
				if (!sessionRef || !viewportRef || !carMeshRef) return;
				sessionRef.restart(false);
				accumulator.reset();
				carMeshRef.updateFromState(sessionRef.vehicle);
				cameraRig.snapToVehicle(viewportRef.camera, sessionRef.vehicle);
				hud.clearBanner();
				syncHudNow(0);
			},
			toggleMute: () => {
				soundRef?.unlock();
				onMuteToggle?.();
			},
			finishEarly: () => {
				if (!sessionRef) return;
				onSessionFinish?.(buildSummary(sessionRef));
			}
		};
		onControlsReady?.(controls);

		const handleGestureUnlock = (): void => {
			soundRef?.unlock();
		};
		window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
		window.addEventListener('keydown', handleGestureUnlock, { passive: true });

		let lastTimeMs = performance.now();
		let hudTimer = 0;

		const frame = (nowMs: number): void => {
			if (!active || !viewportRef) return;
			const deltaSeconds = Math.min(0.1, Math.max(0, (nowMs - lastTimeMs) / 1000));
			lastTimeMs = nowMs;

			const frameInput = inputController.poll(deltaSeconds);
			if (frameInput.mutePressed) {
				controls.toggleMute();
			}
			if (frameInput.pausePressed && (phase === 'racing' || phase === 'paused')) {
				controls.togglePause();
			}

			const session = sessionRef;
			const carMesh = carMeshRef;

			if (session && carMesh) {
				session.setPaused(phase !== 'racing');

				if (phase === 'racing') {
					stepInput.throttle = frameInput.throttle;
					stepInput.brake = frameInput.brake;
					stepInput.steer = frameInput.steer;
					stepInput.handbrake = frameInput.handbrake;
					if (frameInput.resetPressed) stepInput.resetPressed = true;
					stepInput.pausePressed = false;
					if (frameInput.cameraPressed) stepInput.cameraPressed = true;
					stepInput.mutePressed = false;

					let hitBarrierEdge = false;
					accumulator.advance(deltaSeconds, (dt) => {
						const events = session.step(dt, stepInput);
						if (events.hitBarrierEdge) hitBarrierEdge = true;

						if (events.completedLapTime !== null) {
							hud.applyStepEvents(events);
							soundRef?.playCue(events.isNewBestLap ? 'best_lap' : 'lap');
							onLapComplete?.(events.completedLapTime);
							syncHudNow(0);
							if (events.sessionCompleted) {
								onSessionFinish?.(buildSummary(session));
							}
						} else if (events.completedSector !== null) {
							hud.applyStepEvents(events);
							soundRef?.playCue('sector');
						}

						stepInput.resetPressed = false;
						stepInput.cameraPressed = false;
					});

					carMesh.updateFromState(session.vehicle);
					cameraRig.update(viewportRef.camera, session.vehicle, deltaSeconds);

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
					audioScratch.paused = false;
					soundRef?.update(audioScratch);
				} else {
					if (phase === 'menu' || phase === 'select' || phase === 'results') {
						cameraRig.updateOrbit(viewportRef.camera, session.vehicle, deltaSeconds);
					}
					audioScratch.paused = true;
					soundRef?.update(audioScratch);
				}

				hudTimer += deltaSeconds;
				if (hudTimer >= 0.05) {
					syncHudNow(hudTimer);
					hudTimer = 0;
				}
			}

			viewportRef.render();
			rafId = requestAnimationFrame(frame);
		};

		rafId = requestAnimationFrame(frame);

		return () => {
			active = false;
			cancelAnimationFrame(rafId);
			window.removeEventListener('pointerdown', handleGestureUnlock);
			window.removeEventListener('keydown', handleGestureUnlock);
			soundRef?.dispose();
			soundRef = null;
			inputController.dispose();
			if (carMeshRef && viewportRef) {
				viewportRef.scene.remove(carMeshRef.group);
				carMeshRef.dispose();
			}
			carMeshRef = null;
			sessionRef = null;
			activeTrackId = '';
			activeLiveryHex = '';
			viewportRef?.dispose();
			viewportRef = null;
		};
	});

	// Reactively swap track, car livery, and tuning without recreating WebGL context
	$effect(() => {
		const viewport = viewportRef;
		if (!viewport) return;

		if (activeTrackId !== track.id) {
			activeTrackId = track.id;
			sessionRef = new FreeDriveSession(track, tuning);
			viewport.mountTrack(sessionRef.trackIndex, track, atmosphere);
			accumulator.reset();
			hud.clearBanner();
			cameraRig.snapToVehicle(viewport.camera, sessionRef.vehicle);
			syncHudNow(0);
		} else {
			sessionRef?.setTuning(tuning);
			viewport.setAtmosphere(track, atmosphere);
		}

		if (activeLiveryHex !== liveryHex || !carMeshRef) {
			activeLiveryHex = liveryHex;
			if (carMeshRef) {
				viewport.scene.remove(carMeshRef.group);
				carMeshRef.dispose();
			}
			carMeshRef = createCarMesh(liveryHex);
			if (sessionRef) {
				carMeshRef.updateFromState(sessionRef.vehicle);
			}
			viewport.scene.add(carMeshRef.group);
		}
	});

	$effect(() => {
		soundRef?.setMuted(muted);
		hud.muted = muted;
		hud.paused = phase === 'paused';
	});
</script>

<div class="relative h-dvh w-dvw overflow-hidden bg-[#141413] select-none">
	<canvas bind:this={canvasEl} class="block h-full w-full" aria-label="Kerb Racing 3D Viewport"
	></canvas>

	{#if initError}
		<div
			role="alert"
			class="absolute inset-0 flex items-center justify-center bg-[#141413]/92 p-6 text-center text-[#f4f4f1]"
		>
			<div class="max-w-md rounded-xl border border-[#b92b27]/45 bg-[#1c1c1a] p-6 shadow-2xl">
				<h2 class="text-lg font-semibold text-[#e05a55]">WebGL Unavailable</h2>
				<p class="mt-2 text-sm text-[#d6d6d0]">{initError}</p>
			</div>
		</div>
	{/if}
</div>
