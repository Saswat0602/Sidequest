<script lang="ts">
	import { getContext, untrack } from 'svelte';
	import {
		GAME_RUNTIME_FAILURE,
		guardGameCallback,
		type RuntimeFailureHandler
	} from '#lib/platform/engine/runtime-recovery.js';
	import {
		createSoundEngine,
		type SoundEngineHandle
	} from '#lib/games/kerb-racing/audio/sound-engine.js';
	import {
		applyKerbStepEvents,
		copyVehicleArrayToPoses,
		copyVehicleToPose,
		createEmptyAudioScratch,
		createEmptyTelemetryScratch,
		createPoseSlot,
		MAX_KERB_GRID,
		type PoseSlot,
		writeSessionAudioTelemetry
	} from '#lib/games/kerb-racing/game/canvas-sync.js';
	import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';
	import type {
		AppPhase,
		GameCanvasControls,
		HudState,
		SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import { RaceSession } from '#lib/games/kerb-racing/game/session.js';
	import {
		DEFAULT_VEHICLE_TUNING,
		type VehicleTuning
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
	import type {
		RaceConfig,
		SessionMode,
		TrackAtmosphereMode
	} from '#lib/games/kerb-racing/progression/types.js';
	import { ChaseCameraRig } from '#lib/games/kerb-racing/renderer/camera.js';
	import { createCarMesh } from '#lib/games/kerb-racing/renderer/car-mesh.js';
	import { createRaceFxPool } from '#lib/games/kerb-racing/renderer/particles.js';
	import {
		attachKerbCanvasInputListeners,
		createKerbControlsHandle,
		disposeAllCanvasMeshes,
		type KerbSceneMeshes,
		rebuildSceneMeshesAfterRestore,
		reconcileCanvasTrackAndLivery,
		updateInterpolatedSceneMeshes
	} from '#lib/games/kerb-racing/renderer/scene-lifecycle.js';
	import { createViewport, type ViewportHandle } from '#lib/games/kerb-racing/renderer/viewport.js';
	import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import KerbCanvasOverlays from '#lib/games/kerb-racing/ui/KerbCanvasOverlays.svelte';
	import {
		createInputController,
		type InputControllerHandle
	} from '#lib/platform/input/controller.js';
	import { createEmptyInputFrame, type InputFrame } from '#lib/platform/input/types.js';
	import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';

	const reportFailure = getContext<RuntimeFailureHandler | undefined>(GAME_RUNTIME_FAILURE);

	interface Props {
		track?: TrackDefinition;
		liveryHex?: string;
		upgradeTier?: number;
		tuning?: VehicleTuning;
		atmosphere?: TrackAtmosphereMode;
		mode?: SessionMode;
		raceConfig?: Partial<RaceConfig>;
		phase?: AppPhase;
		muted?: boolean;
		hud: HudState;
		onLapComplete?: (lapTimeSeconds: number, lapWallHits: number) => void;
		onBestGhostUpdated?: (lapTimeSeconds: number, samples: readonly GhostSample[]) => void;
		onSessionFinish?: (summary: SessionResultSummary) => void;
		onPauseToggle?: () => void;
		onMuteToggle?: () => void;
		onControlsReady?: (controls: GameCanvasControls) => void;
	}

	let {
		track = CLUB_CIRCUIT,
		liveryHex = '#b92b27',
		upgradeTier = 0,
		tuning = DEFAULT_VEHICLE_TUNING,
		atmosphere = 'auto',
		mode = 'race',
		raceConfig,
		phase = 'racing',
		muted = false,
		hud,
		onLapComplete,
		onBestGhostUpdated,
		onSessionFinish,
		onPauseToggle,
		onMuteToggle,
		onControlsReady
	}: Props = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let initError = $state<string | null>(null);
	let contextLost = $state(false);
	let syncKerbLoop: (() => void) | null = null;
	let renderPausedSnapshot: (() => void) | null = null;

	let viewportRef: ViewportHandle | null = null;
	let sessionRef: RaceSession | null = null;
	const meshes: KerbSceneMeshes = {
		carMesh: null,
		ghostMesh: null,
		aiMeshes: [],
		fxPool: null,
		racingLineMesh: null
	};
	let soundRef: SoundEngineHandle | null = null;
	let inputRef: InputControllerHandle | null = null;
	let activeSessionKey = '';
	let activeTrackDirKey = '';
	let activeLiveryHex = '';

	const cameraRig = new ChaseCameraRig();
	const accumulator = new FixedStepAccumulator();
	const prevPoses: PoseSlot[] = Array.from({ length: MAX_KERB_GRID }, createPoseSlot);
	const currPoses: PoseSlot[] = Array.from({ length: MAX_KERB_GRID }, createPoseSlot);
	let playerInterpScratch: VehicleState | null = null;
	let aiInterpScratch: VehicleState | null = null;
	const telemetryScratch = createEmptyTelemetryScratch();
	const audioScratch = createEmptyAudioScratch();
	const stepInput = createEmptyInputFrame();
	let touchRewindHeld = false;
	let queuedTouchReset = false;
	let queuedTouchShiftUp = false;
	let queuedTouchShiftDown = false;

	function syncHudNow(dt = 0): void {
		if (!sessionRef) return;
		hud.syncFromTelemetry(sessionRef.readTelemetry(telemetryScratch), dt);
		hud.cameraMode = cameraRig.getMode();
		hud.paused = phase === 'paused';
		hud.muted = muted;
	}

	function advanceRacingFrame(
		viewport: ViewportHandle,
		session: RaceSession,
		frameInput: InputFrame,
		deltaSeconds: number
	): void {
		stepInput.throttle = frameInput.throttle;
		stepInput.brake = frameInput.brake;
		stepInput.steer = frameInput.steer;
		stepInput.handbrake = frameInput.handbrake;
		stepInput.rewindHeld = frameInput.rewindHeld || touchRewindHeld;
		if (frameInput.resetPressed || queuedTouchReset) stepInput.resetPressed = true;
		if (frameInput.shiftUpPressed || queuedTouchShiftUp) stepInput.shiftUpPressed = true;
		if (frameInput.shiftDownPressed || queuedTouchShiftDown) stepInput.shiftDownPressed = true;
		queuedTouchReset = false;
		queuedTouchShiftUp = false;
		queuedTouchShiftDown = false;

		let hitBarrierEdge = false;
		let resetTriggered = false;
		const stepResult = accumulator.advance(deltaSeconds, (dt) => {
			copyVehicleArrayToPoses(session.vehicles, prevPoses);
			if (stepInput.resetPressed) resetTriggered = true;
			const events = session.step(dt, stepInput);
			copyVehicleArrayToPoses(session.vehicles, currPoses);
			if (events.hitBarrierEdge) {
				hitBarrierEdge = true;
				cameraRig.triggerShake(0.35);
			}
			applyKerbStepEvents({
				session,
				events,
				hud,
				sound: soundRef,
				syncHudNow,
				onLapComplete,
				onBestGhostUpdated,
				onSessionFinish
			});
			stepInput.resetPressed = false;
			stepInput.shiftUpPressed = false;
			stepInput.shiftDownPressed = false;
		});

		if (resetTriggered) {
			copyVehicleToPose(session.vehicle, prevPoses[0]);
			copyVehicleToPose(session.vehicle, currPoses[0]);
			cameraRig.snapToVehicle(viewport.camera, session.vehicle);
		}

		const playerScratch = playerInterpScratch ?? { ...session.vehicle };
		const aiScratch = aiInterpScratch ?? { ...session.vehicle };
		playerInterpScratch = playerScratch;
		aiInterpScratch = aiScratch;
		const renderPlayer = updateInterpolatedSceneMeshes({
			meshes,
			session,
			alpha: stepResult.alpha,
			prevPoses,
			currPoses,
			playerScratch,
			aiScratch
		});
		cameraRig.update(viewport.camera, renderPlayer, deltaSeconds);
		viewport.updateSunShadowFocus?.(renderPlayer.x, renderPlayer.y, renderPlayer.z);
		if (!session.countdownActive && !session.rewinding) {
			meshes.fxPool?.emitFromVehicle(session.vehicle, hitBarrierEdge, deltaSeconds);
		}
		meshes.fxPool?.update(deltaSeconds);
		meshes.racingLineMesh?.updateForSpeed(renderPlayer.speed);
		viewport.setGantryLights(session.countdownActive ? session.lightsLit : 0);
		writeSessionAudioTelemetry(audioScratch, session, hitBarrierEdge);
		soundRef?.update(audioScratch);
	}

	// Primary WebGL & RAF host lifecycle (created once on canvas mount)
	$effect(() => {
		const canvas = canvasEl;
		if (!canvas) return;

		return untrack(() => {
			let rafId = 0;
			let active = true;
			let lastTimeMs = performance.now();
			let hudTimer = 0;

			try {
				viewportRef = createViewport(canvas, {
					onRuntimeError: reportFailure,
					onContextLost: () => {
						contextLost = true;
						inputRef?.reset();
						stepInput.resetPressed = false;
						stepInput.shiftUpPressed = false;
						stepInput.shiftDownPressed = false;
						sessionRef?.setPaused(true);
						audioScratch.paused = true;
						soundRef?.update(audioScratch);
						if (phase === 'racing') onPauseToggle?.();
						syncKerbLoop?.();
						syncHudNow(0);
					},
					onContextRestored: () => {
						if (!active || !viewportRef) return;
						inputRef?.reset();
						rebuildSceneMeshesAfterRestore({
							viewport: viewportRef,
							meshes,
							session: sessionRef,
							track,
							atmosphere,
							liveryHex,
							upgradeTier,
							prevPoses,
							currPoses
						});
						if (sessionRef) cameraRig.snapToVehicle(viewportRef.camera, sessionRef.vehicle);
						viewportRef.resize(
							canvas.clientWidth || window.innerWidth || 1280,
							canvas.clientHeight || window.innerHeight || 720
						);
						accumulator.reset();
						lastTimeMs = performance.now();
						contextLost = false;
						syncHudNow(0);
						viewportRef.render();
						syncKerbLoop?.();
					}
				});
			} catch (err) {
				initError = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D viewport.';
				return;
			}

			meshes.fxPool = createRaceFxPool(viewportRef.scene);
			meshes.ghostMesh = createCarMesh('#38bdf8', { ghost: true });
			meshes.ghostMesh.group.visible = false;
			viewportRef.scene.add(meshes.ghostMesh.group);

			const inputController = createInputController(window);
			inputRef = inputController;
			soundRef = createSoundEngine();
			soundRef.setMuted(muted);

			const controls = createKerbControlsHandle({
				inputController,
				getSession: () => sessionRef,
				getViewport: () => viewportRef,
				isContextLost: () => contextLost,
				meshes,
				accumulator,
				cameraRig,
				hud,
				prevPoses,
				currPoses,
				getSound: () => soundRef,
				syncHudNow,
				onResetCar: () => {
					queuedTouchReset = true;
				},
				onShiftUp: () => {
					queuedTouchShiftUp = true;
				},
				onShiftDown: () => {
					queuedTouchShiftDown = true;
				},
				onSetRewindHeld: (held: boolean) => {
					touchRewindHeld = held;
				},
				onPauseToggle,
				onMuteToggle,
				onSessionFinish
			});
			onControlsReady?.(controls);

			const isLoopActive = (): boolean =>
				active &&
				!contextLost &&
				Boolean(viewportRef) &&
				!viewportRef?.isContextLost() &&
				phase !== 'paused' &&
				!(typeof document !== 'undefined' && document.hidden);

			const suspendKerbLoop = (paintPausedFrame: boolean): void => {
				if (rafId !== 0) cancelAnimationFrame(rafId);
				rafId = 0;
				accumulator.reset();
				sessionRef?.setPaused(true);
				audioScratch.paused = true;
				soundRef?.update(audioScratch);
				if (
					paintPausedFrame &&
					viewportRef &&
					!contextLost &&
					!viewportRef.isContextLost() &&
					!document.hidden
				) {
					viewportRef.render();
					syncHudNow(0);
				}
			};

			const frame = guardGameCallback((nowMs: number): void => {
				if (!active || !viewportRef) return;
				if (!isLoopActive()) {
					suspendKerbLoop(phase === 'paused');
					return;
				}
				const deltaSeconds = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
				lastTimeMs = nowMs;
				cameraRig.setShakeEnabled(platformPrefs.screenShake);

				const frameInput = inputController.poll(deltaSeconds);
				if (frameInput.mutePressed) controls.toggleMute();
				if (frameInput.cameraPressed && phase === 'racing') controls.cycleCamera();
				if (frameInput.pausePressed && (phase === 'racing' || phase === 'paused'))
					controls.togglePause();

				const session = sessionRef;
				if (session && meshes.carMesh) {
					session.setPaused(phase !== 'racing');
					if (phase === 'racing') {
						advanceRacingFrame(viewportRef, session, frameInput, deltaSeconds);
					} else {
						if (meshes.ghostMesh) meshes.ghostMesh.group.visible = false;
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
				rafId = isLoopActive() ? requestAnimationFrame(frame) : 0;
			}, reportFailure);

			syncKerbLoop = () => {
				if (!active || !viewportRef) return;
				if (!isLoopActive()) {
					suspendKerbLoop(phase === 'paused');
					return;
				}
				if (rafId === 0) {
					lastTimeMs = performance.now();
					accumulator.reset();
					rafId = requestAnimationFrame(frame);
				}
			};
			renderPausedSnapshot = () => {
				if (
					active &&
					viewportRef &&
					!isLoopActive() &&
					!contextLost &&
					!viewportRef.isContextLost() &&
					!document.hidden
				) {
					viewportRef.render();
				}
			};

			const detachListeners = attachKerbCanvasInputListeners({
				canvas,
				cameraRig,
				getSound: () => soundRef,
				isPaused: () => phase === 'paused',
				controls,
				onVisibilityChange: () => syncKerbLoop?.()
			});
			syncKerbLoop();

			return () => {
				active = false;
				syncKerbLoop = null;
				renderPausedSnapshot = null;
				detachListeners();
				if (rafId !== 0) cancelAnimationFrame(rafId);
				rafId = 0;
				soundRef?.dispose();
				soundRef = null;
				inputController.dispose();
				inputRef = null;
				if (viewportRef) disposeAllCanvasMeshes(viewportRef, meshes);
				sessionRef = null;
				activeSessionKey = '';
				activeTrackDirKey = '';
				activeLiveryHex = '';
				viewportRef?.dispose();
				viewportRef = null;
				contextLost = false;
			};
		});
	});

	$effect(() => {
		const viewport = viewportRef;
		if (!viewport) return;
		const syncState = {
			activeSessionKey,
			activeTrackDirKey,
			activeLiveryHex,
			session: sessionRef
		};
		reconcileCanvasTrackAndLivery({
			viewport,
			meshes,
			state: syncState,
			track,
			mode,
			tuning,
			atmosphere,
			liveryHex,
			upgradeTier,
			raceConfig,
			prevPoses,
			currPoses,
			accumulator,
			hud,
			cameraRig,
			syncHudNow
		});
		activeSessionKey = syncState.activeSessionKey;
		activeTrackDirKey = syncState.activeTrackDirKey;
		activeLiveryHex = syncState.activeLiveryHex;
		sessionRef = syncState.session;
		renderPausedSnapshot?.();
		void inputRef;
	});

	$effect(() => {
		soundRef?.setMuted(muted);
		hud.muted = muted;
		hud.paused = phase === 'paused';
		void contextLost;
		syncKerbLoop?.();
	});
</script>

<div
	class="relative h-full w-full overflow-hidden bg-[#141413] select-none"
	style="touch-action: none;"
>
	<canvas
		bind:this={canvasEl}
		class="block h-full w-full select-none"
		style="touch-action: none; user-select: none; -webkit-user-select: none;"
		aria-label="Kerb Racing 3D Viewport"
	></canvas>
	<KerbCanvasOverlays {initError} {contextLost} />
</div>
