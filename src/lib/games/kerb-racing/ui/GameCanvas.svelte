<script lang="ts">
	import { untrack } from 'svelte';
	import {
		createSoundEngine,
		type SoundEngineHandle
	} from '#lib/games/kerb-racing/audio/sound-engine.js';
	import type { AudioTelemetry } from '#lib/games/kerb-racing/audio/types.js';
	import type { GhostSample } from '#lib/games/kerb-racing/game/ghost.js';
	import type {
		AppPhase,
		GameCanvasControls,
		HudState,
		SessionResultSummary
	} from '#lib/games/kerb-racing/game/hud-state.svelte.js';
	import { RaceSession, type TelemetrySnapshot } from '#lib/games/kerb-racing/game/session.js';
	import {
		DEFAULT_VEHICLE_TUNING,
		type VehicleTuning
	} from '#lib/games/kerb-racing/physics/catalog.js';
	import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
	import type {
		SessionMode,
		TrackAtmosphereMode
	} from '#lib/games/kerb-racing/progression/types.js';
	import { ChaseCameraRig } from '#lib/games/kerb-racing/renderer/camera.js';
	import { type CarMeshHandle, createCarMesh } from '#lib/games/kerb-racing/renderer/car-mesh.js';
	import {
		createRaceFxPool,
		type RaceFxPoolHandle
	} from '#lib/games/kerb-racing/renderer/particles.js';
	import { createViewport, type ViewportHandle } from '#lib/games/kerb-racing/renderer/viewport.js';
	import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
	import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
	import {
		createInputController,
		type InputControllerHandle
	} from '#lib/platform/input/controller.js';
	import { attachPlaySurfaceGuards } from '#lib/platform/input/surface-guards.js';
	import { createEmptyInputFrame, type TouchInputOverride } from '#lib/platform/input/types.js';
	import { FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
	import { platformPrefs } from '#lib/platform/preferences.svelte.js';

	interface Props {
		track?: TrackDefinition;
		liveryHex?: string;
		tuning?: VehicleTuning;
		atmosphere?: TrackAtmosphereMode;
		mode?: SessionMode;
		phase?: AppPhase;
		muted?: boolean;
		hud: HudState;
		onLapComplete?: (lapTimeSeconds: number) => void;
		onBestGhostUpdated?: (lapTimeSeconds: number, samples: readonly GhostSample[]) => void;
		onSessionFinish?: (summary: SessionResultSummary) => void;
		onPauseToggle?: () => void;
		onMuteToggle?: () => void;
		onControlsReady?: (controls: GameCanvasControls) => void;
	}

	interface PoseSlot {
		x: number;
		y: number;
		z: number;
		yaw: number;
		pitch: number;
		roll: number;
		suspensionHeave: number;
		steerAngle: number;
		wheelRotation: number;
		brakeApplied: number;
	}

	const MAX_GRID = 8;

	function createPoseSlot(): PoseSlot {
		return {
			x: 0,
			y: 0,
			z: 0,
			yaw: 0,
			pitch: 0,
			roll: 0,
			suspensionHeave: 0,
			steerAngle: 0,
			wheelRotation: 0,
			brakeApplied: 0
		};
	}

	function copyVehicleToPose(src: VehicleState, dst: PoseSlot): void {
		dst.x = src.x;
		dst.y = src.y;
		dst.z = src.z;
		dst.yaw = src.yaw;
		dst.pitch = src.pitch;
		dst.roll = src.roll;
		dst.suspensionHeave = src.suspensionHeave;
		dst.steerAngle = src.steerAngle;
		dst.wheelRotation = src.wheelRotation;
		dst.brakeApplied = src.brakeApplied;
	}

	function wrapAngleDiff(target: number, current: number): number {
		const diff = target - current;
		return Math.atan2(Math.sin(diff), Math.cos(diff));
	}

	function interpolatePoseInto(
		prev: PoseSlot,
		curr: PoseSlot,
		alpha: number,
		baseState: VehicleState,
		out: VehicleState
	): VehicleState {
		Object.assign(out, baseState);
		out.x = prev.x + (curr.x - prev.x) * alpha;
		out.y = prev.y + (curr.y - prev.y) * alpha;
		out.z = prev.z + (curr.z - prev.z) * alpha;
		out.yaw = prev.yaw + wrapAngleDiff(curr.yaw, prev.yaw) * alpha;
		out.pitch = prev.pitch + (curr.pitch - prev.pitch) * alpha;
		out.roll = prev.roll + (curr.roll - prev.roll) * alpha;
		out.suspensionHeave =
			prev.suspensionHeave + (curr.suspensionHeave - prev.suspensionHeave) * alpha;
		out.steerAngle = prev.steerAngle + (curr.steerAngle - prev.steerAngle) * alpha;
		out.wheelRotation = prev.wheelRotation + (curr.wheelRotation - prev.wheelRotation) * alpha;
		out.brakeApplied = curr.brakeApplied;
		return out;
	}

	let {
		track = CLUB_CIRCUIT,
		liveryHex = '#b92b27',
		tuning = DEFAULT_VEHICLE_TUNING,
		atmosphere = 'auto',
		mode = 'race',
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
	let carMeshRef: CarMeshHandle | null = null;
	let ghostMeshRef: CarMeshHandle | null = null;
	let aiMeshRefs: CarMeshHandle[] = [];
	let fxPoolRef: RaceFxPoolHandle | null = null;
	let soundRef: SoundEngineHandle | null = null;
	let inputRef: InputControllerHandle | null = null;
	let activeTrackId = '';
	let activeMode: SessionMode | '' = '';
	let activeLiveryHex = '';

	const cameraRig = new ChaseCameraRig();
	const accumulator = new FixedStepAccumulator();

	const prevPoses: PoseSlot[] = Array.from({ length: MAX_GRID }, createPoseSlot);
	const currPoses: PoseSlot[] = Array.from({ length: MAX_GRID }, createPoseSlot);
	let playerInterpScratch: VehicleState | null = null;
	let aiInterpScratch: VehicleState | null = null;

	const telemetryScratch: TelemetrySnapshot = {
		mode: 'race',
		speedKmh: 0,
		speedMps: 0,
		gear: 1,
		rpmNormalized: 0,
		throttle: 0,
		slipAngle: 0,
		surface: 'asphalt',
		onKerb: false,
		hitBarrier: false,
		slipstreaming: false,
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
		position: 1,
		gridCount: 1,
		gapToLeaderSeconds: 0,
		countdownActive: false,
		lightsLit: 0,
		lightsOutActive: false,
		launchRpmNormalized: 0.15,
		opponentDots: [],
		opponentCount: 0,
		ghostActive: false,
		rewinding: false,
		rewindFillRatio: 0,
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

	function isNightSceneActive(def: TrackDefinition, modeSetting: TrackAtmosphereMode): boolean {
		return modeSetting === 'night' || (modeSetting === 'auto' && def.lighting.night);
	}

	function disposeAiMeshes(viewport: ViewportHandle): void {
		for (let i = 0; i < aiMeshRefs.length; i += 1) {
			viewport.scene.remove(aiMeshRefs[i].group);
			aiMeshRefs[i].dispose();
		}
		aiMeshRefs = [];
	}

	function syncPoseBuffers(session: RaceSession): void {
		for (let i = 0; i < session.vehicles.length && i < MAX_GRID; i += 1) {
			copyVehicleToPose(session.vehicles[i], prevPoses[i]);
			copyVehicleToPose(session.vehicles[i], currPoses[i]);
		}
	}

	function syncAiMeshes(viewport: ViewportHandle, session: RaceSession): void {
		for (let i = 0; i < aiMeshRefs.length && i < session.aiSlots.length; i += 1) {
			aiMeshRefs[i].updateFromState(session.aiSlots[i].vehicle);
		}
		if (ghostMeshRef) {
			ghostMeshRef.group.visible = session.ghostActive;
			if (session.ghostActive) {
				ghostMeshRef.updateFromState(session.ghostVehicle);
			}
		}
		void viewport;
	}

	function rebuildSceneMeshesAfterRestore(viewport: ViewportHandle): void {
		const session = sessionRef;
		const nightLights = isNightSceneActive(track, atmosphere);

		disposeAiMeshes(viewport);
		if (carMeshRef) {
			viewport.scene.remove(carMeshRef.group);
			carMeshRef.dispose();
			carMeshRef = null;
		}
		if (ghostMeshRef) {
			viewport.scene.remove(ghostMeshRef.group);
			ghostMeshRef.dispose();
			ghostMeshRef = null;
		}
		fxPoolRef?.dispose();
		fxPoolRef = createRaceFxPool(viewport.scene);

		ghostMeshRef = createCarMesh('#38bdf8', { ghost: true });
		ghostMeshRef.group.visible = Boolean(session?.ghostActive);
		viewport.scene.add(ghostMeshRef.group);

		if (session) {
			const castShadows = viewport.getQualityProfile().directionalShadows;
			viewport.mountTrack(session.trackIndex, track, atmosphere);
			for (let i = 0; i < session.aiSlots.length; i += 1) {
				const slot = session.aiSlots[i];
				const aiMesh = createCarMesh(slot.entry.liveryHex, { nightLights, castShadows });
				aiMesh.updateFromState(slot.vehicle);
				viewport.scene.add(aiMesh.group);
				aiMeshRefs.push(aiMesh);
			}
			syncPoseBuffers(session);
			syncAiMeshes(viewport, session);
		}

		carMeshRef = createCarMesh(liveryHex, {
			nightLights,
			castShadows: viewport.getQualityProfile().directionalShadows
		});
		if (session) {
			carMeshRef.updateFromState(session.vehicle);
			cameraRig.snapToVehicle(viewport.camera, session.vehicle);
		}
		viewport.scene.add(carMeshRef.group);
		viewport.compile();

		if (canvasEl) {
			viewport.resize(
				canvasEl.clientWidth || window.innerWidth || 1280,
				canvasEl.clientHeight || window.innerHeight || 720
			);
		}
		accumulator.reset();
	}

	function syncHudNow(dt = 0): void {
		if (!sessionRef) return;
		hud.syncFromTelemetry(sessionRef.readTelemetry(telemetryScratch), dt);
		hud.cameraMode = cameraRig.getMode();
		hud.paused = phase === 'paused';
		hud.muted = muted;
	}

	function buildSummary(session: RaceSession): SessionResultSummary {
		const lapTimes = [...session.lapTimes];
		const bestLapSeconds = lapTimes.length > 0 ? Math.min(...lapTimes) : null;
		const totalLapSum = lapTimes.reduce((sum, t) => sum + t, 0);
		const totalTimeSeconds = session.raceElapsedTime > 0 ? session.raceElapsedTime : totalLapSum;
		const standings = session.buildStandingSummary();
		const playerRow = standings.find((r) => r.isPlayer);
		return {
			trackId: session.definition.id,
			mode: session.mode,
			lapTimes,
			bestLapSeconds,
			totalTimeSeconds,
			playerPosition: playerRow?.position ?? 1,
			gridCount: session.vehicles.length,
			standings
		};
	}

	// Primary WebGL & RAF host lifecycle (created once on canvas mount)
	$effect(() => {
		const canvas = canvasEl;
		if (!canvas) return;

		return untrack(() => {
			let rafId = 0;
			let active = true;

			try {
				viewportRef = createViewport(canvas, {
					onContextLost: () => {
						contextLost = true;
						sessionRef?.setPaused(true);
						audioScratch.paused = true;
						soundRef?.update(audioScratch);
						if (phase === 'racing') {
							onPauseToggle?.();
						}
						syncKerbLoop?.();
					},
					onContextRestored: () => {
						if (!active || !viewportRef) return;
						rebuildSceneMeshesAfterRestore(viewportRef);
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

			fxPoolRef = createRaceFxPool(viewportRef.scene);
			ghostMeshRef = createCarMesh('#38bdf8', { ghost: true });
			ghostMeshRef.group.visible = false;
			viewportRef.scene.add(ghostMeshRef.group);

			const inputController = createInputController(window);
			inputRef = inputController;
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
					syncPoseBuffers(sessionRef);
					fxPoolRef?.clear();
					carMeshRef.updateFromState(sessionRef.vehicle);
					syncAiMeshes(viewportRef, sessionRef);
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
				},
				cycleCamera: () => {
					hud.cameraMode = cameraRig.cycleMode();
				},
				setTouchInput: (touch: TouchInputOverride | null) => {
					inputController.setTouchOverride(touch);
				},
				loadGhostSamples: (samples: readonly GhostSample[]) => {
					sessionRef?.ghostRecorder.loadBestSamples(samples);
				},
				getRenderMetrics: () => viewportRef?.getInfo() ?? null
			};
			onControlsReady?.(controls);

			const handleGestureUnlock = (): void => {
				soundRef?.unlock();
			};
			const handlePausedShortcutKey = (event: KeyboardEvent): void => {
				if (phase !== 'paused' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
					return;
				}
				if (event.code === 'KeyP') {
					event.preventDefault();
					controls.togglePause();
				} else if (event.code === 'KeyM') {
					event.preventDefault();
					controls.toggleMute();
				}
			};
			const detachSurfaceGuards = attachPlaySurfaceGuards(canvas);
			window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
			window.addEventListener('keydown', handleGestureUnlock, { passive: true });
			window.addEventListener('keydown', handlePausedShortcutKey);

			let lastTimeMs = performance.now();
			let hudTimer = 0;

			const isLoopActive = (): boolean =>
				active &&
				!contextLost &&
				Boolean(viewportRef) &&
				!viewportRef?.isContextLost() &&
				phase !== 'paused' &&
				!(typeof document !== 'undefined' && document.hidden);

			const suspendKerbLoop = (paintPausedFrame: boolean): void => {
				if (rafId !== 0) {
					cancelAnimationFrame(rafId);
					rafId = 0;
				}
				accumulator.reset();
				sessionRef?.setPaused(true);
				audioScratch.paused = true;
				soundRef?.update(audioScratch);
				if (
					paintPausedFrame &&
					viewportRef &&
					!contextLost &&
					!viewportRef.isContextLost() &&
					!(typeof document !== 'undefined' && document.hidden)
				) {
					viewportRef.render();
					syncHudNow(0);
				}
			};

			const frame = (nowMs: number): void => {
				if (!active || !viewportRef) return;
				if (!isLoopActive()) {
					suspendKerbLoop(phase === 'paused');
					return;
				}
				const deltaSeconds = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
				lastTimeMs = nowMs;
				cameraRig.setShakeEnabled(platformPrefs.screenShake);

				const frameInput = inputController.poll(deltaSeconds);
				if (frameInput.mutePressed) {
					controls.toggleMute();
				}
				if (frameInput.cameraPressed && phase === 'racing') {
					controls.cycleCamera();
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
						stepInput.rewindHeld = frameInput.rewindHeld;
						if (frameInput.resetPressed) stepInput.resetPressed = true;
						stepInput.pausePressed = false;
						stepInput.cameraPressed = false;
						stepInput.mutePressed = false;

						let hitBarrierEdge = false;
						let resetTriggered = false;
						const stepResult = accumulator.advance(deltaSeconds, (dt) => {
							for (let i = 0; i < session.vehicles.length && i < MAX_GRID; i += 1) {
								copyVehicleToPose(session.vehicles[i], prevPoses[i]);
							}
							if (stepInput.resetPressed) {
								resetTriggered = true;
							}

							const events = session.step(dt, stepInput);

							for (let i = 0; i < session.vehicles.length && i < MAX_GRID; i += 1) {
								copyVehicleToPose(session.vehicles[i], currPoses[i]);
							}

							if (events.hitBarrierEdge) {
								hitBarrierEdge = true;
								cameraRig.triggerShake(0.35);
							}
							if (events.countdownTick) {
								soundRef?.playCue('countdown_tick');
								syncHudNow(0);
							}
							if (events.lightsOut) {
								soundRef?.playCue('lights_out');
								hud.applyStepEvents(events);
								syncHudNow(0);
							}

							if (events.completedLapTime !== null) {
								hud.applyStepEvents(events);
								soundRef?.playCue(events.isNewBestLap ? 'best_lap' : 'lap');
								onLapComplete?.(events.completedLapTime);
								if (
									events.isNewBestLap &&
									session.mode === 'time-trial' &&
									session.ghostRecorder.hasBestGhost()
								) {
									onBestGhostUpdated?.(
										events.completedLapTime,
										session.ghostRecorder.exportBestSamples()
									);
								}
								syncHudNow(0);
								if (events.sessionCompleted) {
									onSessionFinish?.(buildSummary(session));
								}
							} else if (events.completedSector !== null) {
								hud.applyStepEvents(events);
								soundRef?.playCue('sector');
							}

							stepInput.resetPressed = false;
						});

						if (resetTriggered) {
							copyVehicleToPose(session.vehicle, prevPoses[0]);
							copyVehicleToPose(session.vehicle, currPoses[0]);
							cameraRig.snapToVehicle(viewportRef.camera, session.vehicle);
						}

						const playerInterp = playerInterpScratch ?? { ...session.vehicle };
						playerInterpScratch = playerInterp;
						const renderPlayer = interpolatePoseInto(
							prevPoses[0],
							currPoses[0],
							stepResult.alpha,
							session.vehicle,
							playerInterp
						);
						carMesh.updateFromState(renderPlayer);

						const aiInterp = aiInterpScratch ?? { ...session.vehicle };
						aiInterpScratch = aiInterp;
						for (let i = 0; i < aiMeshRefs.length && i < session.aiSlots.length; i += 1) {
							const renderAi = interpolatePoseInto(
								prevPoses[i + 1],
								currPoses[i + 1],
								stepResult.alpha,
								session.aiSlots[i].vehicle,
								aiInterp
							);
							aiMeshRefs[i].updateFromState(renderAi);
						}

						if (ghostMeshRef) {
							ghostMeshRef.group.visible = session.ghostActive;
							if (session.ghostActive) {
								ghostMeshRef.updateFromState(session.ghostVehicle);
							}
						}

						cameraRig.update(viewportRef.camera, renderPlayer, deltaSeconds);

						if (!session.countdownActive && !session.rewinding) {
							fxPoolRef?.emitFromVehicle(session.vehicle, hitBarrierEdge, deltaSeconds);
						}
						fxPoolRef?.update(deltaSeconds);

						audioScratch.speedMps = session.vehicle.speed;
						audioScratch.rpmNormalized = session.countdownActive
							? session.launchRpmNormalized
							: Math.max(0, Math.min(1, (session.vehicle.rpm - 2200) / (8800 - 2200)));
						audioScratch.gear = session.vehicle.gear;
						audioScratch.throttle = session.vehicle.throttleApplied;
						audioScratch.slipAngle = session.vehicle.slipAngle;
						audioScratch.surface = session.vehicle.surface;
						audioScratch.hitBarrierEdge = hitBarrierEdge;
						audioScratch.paused = session.rewinding;
						soundRef?.update(audioScratch);
					} else {
						if (ghostMeshRef) {
							ghostMeshRef.group.visible = false;
						}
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
			};

			syncKerbLoop = () => {
				if (!active || !viewportRef) return;
				if (isLoopActive()) {
					if (rafId === 0) {
						lastTimeMs = performance.now();
						accumulator.reset();
						rafId = requestAnimationFrame(frame);
					}
				} else {
					suspendKerbLoop(phase === 'paused');
				}
			};

			renderPausedSnapshot = () => {
				if (
					!active ||
					!viewportRef ||
					isLoopActive() ||
					contextLost ||
					viewportRef.isContextLost() ||
					(typeof document !== 'undefined' && document.hidden)
				) {
					return;
				}
				viewportRef.render();
			};

			const handleVisibility = (): void => {
				syncKerbLoop?.();
			};
			const reducedMotionQuery =
				typeof window !== 'undefined' && typeof window.matchMedia === 'function'
					? window.matchMedia('(prefers-reduced-motion: reduce)')
					: null;
			const syncReducedMotion = (): void => {
				cameraRig.setReducedMotion(Boolean(reducedMotionQuery?.matches));
			};
			syncReducedMotion();
			reducedMotionQuery?.addEventListener('change', syncReducedMotion);
			document.addEventListener('visibilitychange', handleVisibility);
			syncKerbLoop();

			return () => {
				active = false;
				syncKerbLoop = null;
				renderPausedSnapshot = null;
				reducedMotionQuery?.removeEventListener('change', syncReducedMotion);
				detachSurfaceGuards();
				if (rafId !== 0) cancelAnimationFrame(rafId);
				rafId = 0;
				document.removeEventListener('visibilitychange', handleVisibility);
				window.removeEventListener('pointerdown', handleGestureUnlock);
				window.removeEventListener('keydown', handleGestureUnlock);
				window.removeEventListener('keydown', handlePausedShortcutKey);
				soundRef?.dispose();
				soundRef = null;
				inputController.dispose();
				inputRef = null;
				if (carMeshRef && viewportRef) {
					viewportRef.scene.remove(carMeshRef.group);
					carMeshRef.dispose();
				}
				if (ghostMeshRef && viewportRef) {
					viewportRef.scene.remove(ghostMeshRef.group);
					ghostMeshRef.dispose();
				}
				if (viewportRef) {
					disposeAiMeshes(viewportRef);
				}
				fxPoolRef?.dispose();
				fxPoolRef = null;
				carMeshRef = null;
				ghostMeshRef = null;
				sessionRef = null;
				activeTrackId = '';
				activeMode = '';
				activeLiveryHex = '';
				viewportRef?.dispose();
				viewportRef = null;
				contextLost = false;
			};
		});
	});

	// Reactively swap track, mode, car livery, atmosphere, and tuning without recreating WebGL context
	$effect(() => {
		const viewport = viewportRef;
		if (!viewport) return;

		const nightLights = isNightSceneActive(track, atmosphere);
		const castShadows = viewport.getQualityProfile().directionalShadows;

		if (activeTrackId !== track.id || activeMode !== mode) {
			const trackChanged = activeTrackId !== track.id;
			activeTrackId = track.id;
			activeMode = mode;

			disposeAiMeshes(viewport);
			fxPoolRef?.clear();
			sessionRef = new RaceSession(track, tuning, mode, liveryHex);
			syncPoseBuffers(sessionRef);
			if (trackChanged) {
				viewport.mountTrack(sessionRef.trackIndex, track, atmosphere);
			} else {
				viewport.setAtmosphere(track, atmosphere);
			}

			for (let i = 0; i < sessionRef.aiSlots.length; i += 1) {
				const slot = sessionRef.aiSlots[i];
				const aiMesh = createCarMesh(slot.entry.liveryHex, { nightLights, castShadows });
				aiMesh.updateFromState(slot.vehicle);
				viewport.scene.add(aiMesh.group);
				aiMeshRefs.push(aiMesh);
			}

			accumulator.reset();
			hud.clearBanner();
			cameraRig.snapToVehicle(viewport.camera, sessionRef.vehicle);
			syncHudNow(0);
		} else {
			sessionRef?.setTuning(tuning);
			sessionRef?.setPlayerLivery(liveryHex);
			viewport.setAtmosphere(track, atmosphere);
			for (let i = 0; i < aiMeshRefs.length; i += 1) {
				aiMeshRefs[i].setNightLights(nightLights);
			}
		}

		if (activeLiveryHex !== liveryHex || !carMeshRef) {
			activeLiveryHex = liveryHex;
			if (carMeshRef) {
				viewport.scene.remove(carMeshRef.group);
				carMeshRef.dispose();
			}
			carMeshRef = createCarMesh(liveryHex, { nightLights, castShadows });
			if (sessionRef) {
				carMeshRef.updateFromState(sessionRef.vehicle);
			}
			viewport.scene.add(carMeshRef.group);
			viewport.compile();
		} else {
			carMeshRef.setNightLights(nightLights);
		}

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
	{:else if contextLost}
		<div
			role="status"
			data-testid="webgl-context-lost-banner"
			class="absolute inset-0 z-30 flex items-center justify-center bg-[#141413]/88 p-6 text-center text-[#f4f4f1]"
		>
			<div class="max-w-md rounded-xl border border-[#2c2c28] bg-[#1c1c1a] p-6 shadow-2xl">
				<h2 class="text-base font-semibold text-[#f4f4f1]">Restoring 3D Graphics</h2>
				<p class="mt-2 text-sm text-[#b5b5ae]">
					Graphics context was interrupted by the browser. Waiting for automatic recovery...
				</p>
			</div>
		</div>
	{/if}
</div>
