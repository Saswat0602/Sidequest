import type { SoundEngineHandle } from '#lib/games/kerb-racing/audio/sound-engine.js';
import {
	buildSessionResultSummary,
	interpolatePoseInto,
	isNightSceneActive,
	type PoseSlot,
	syncSessionPoseSlots
} from '#lib/games/kerb-racing/game/canvas-sync.js';
import type { GameCanvasControls, HudState } from '#lib/games/kerb-racing/game/hud-state.svelte.js';
import { RaceSession } from '#lib/games/kerb-racing/game/session.js';
import type { VehicleTuning } from '#lib/games/kerb-racing/physics/catalog.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';
import type {
	RaceConfig,
	SessionMode,
	TrackAtmosphereMode
} from '#lib/games/kerb-racing/progression/types.js';
import type { ChaseCameraRig } from '#lib/games/kerb-racing/renderer/camera.js';
import { type CarMeshHandle, createCarMesh } from '#lib/games/kerb-racing/renderer/car-mesh.js';
import {
	createRaceFxPool,
	type RaceFxPoolHandle
} from '#lib/games/kerb-racing/renderer/particles.js';
import {
	createRacingLineMesh,
	type RacingLineMeshHandle
} from '#lib/games/kerb-racing/renderer/racing-line-mesh.js';
import type { ViewportHandle } from '#lib/games/kerb-racing/renderer/viewport.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
import { attachPlaySurfaceGuards } from '#lib/platform/input/surface-guards.js';
import type { FixedStepAccumulator } from '#lib/platform/loop.js';

export interface KerbSceneMeshes {
	carMesh: CarMeshHandle | null;
	ghostMesh: CarMeshHandle | null;
	aiMeshes: CarMeshHandle[];
	fxPool: RaceFxPoolHandle | null;
	racingLineMesh: RacingLineMeshHandle | null;
}

export function disposeAiMeshesInScene(viewport: ViewportHandle, meshes: KerbSceneMeshes): void {
	for (let i = 0; i < meshes.aiMeshes.length; i += 1) {
		viewport.scene.remove(meshes.aiMeshes[i].group);
		meshes.aiMeshes[i].dispose();
	}
	meshes.aiMeshes = [];
}

export function disposeAllCanvasMeshes(viewport: ViewportHandle, meshes: KerbSceneMeshes): void {
	if (meshes.carMesh) {
		viewport.scene.remove(meshes.carMesh.group);
		meshes.carMesh.dispose();
		meshes.carMesh = null;
	}
	if (meshes.ghostMesh) {
		viewport.scene.remove(meshes.ghostMesh.group);
		meshes.ghostMesh.dispose();
		meshes.ghostMesh = null;
	}
	disposeAiMeshesInScene(viewport, meshes);
	if (meshes.racingLineMesh) {
		viewport.scene.remove(meshes.racingLineMesh.mesh);
		meshes.racingLineMesh.dispose();
		meshes.racingLineMesh = null;
	}
	meshes.fxPool?.dispose();
	meshes.fxPool = null;
}

export function syncStaticAiAndGhostMeshes(meshes: KerbSceneMeshes, session: RaceSession): void {
	for (let i = 0; i < meshes.aiMeshes.length && i < session.aiSlots.length; i += 1) {
		meshes.aiMeshes[i].updateFromState(session.aiSlots[i].vehicle);
	}
	if (meshes.ghostMesh) {
		meshes.ghostMesh.group.visible = session.ghostActive;
		if (session.ghostActive) {
			meshes.ghostMesh.updateFromState(session.ghostVehicle);
		}
	}
}

export function mountAiMeshesForSession(
	viewport: ViewportHandle,
	meshes: KerbSceneMeshes,
	session: RaceSession,
	nightLights: boolean,
	castShadows: boolean
): void {
	for (let i = 0; i < session.aiSlots.length; i += 1) {
		const slot = session.aiSlots[i];
		const aiMesh = createCarMesh(slot.entry.liveryHex, { nightLights, castShadows });
		aiMesh.updateFromState(slot.vehicle);
		viewport.scene.add(aiMesh.group);
		meshes.aiMeshes.push(aiMesh);
	}
}

export function syncPlayerCarMeshLivery(
	viewport: ViewportHandle,
	meshes: KerbSceneMeshes,
	session: RaceSession | null,
	liveryHex: string,
	nightLights: boolean,
	castShadows: boolean,
	upgradeTier = 0
): void {
	if (meshes.carMesh) {
		viewport.scene.remove(meshes.carMesh.group);
		meshes.carMesh.dispose();
	}
	meshes.carMesh = createCarMesh(liveryHex, { nightLights, castShadows, upgradeTier });
	if (session) {
		meshes.carMesh.updateFromState(session.vehicle);
	}
	viewport.scene.add(meshes.carMesh.group);
	viewport.compile();
}

export function rebuildSceneMeshesAfterRestore(input: {
	readonly viewport: ViewportHandle;
	readonly meshes: KerbSceneMeshes;
	readonly session: RaceSession | null;
	readonly track: TrackDefinition;
	readonly atmosphere: TrackAtmosphereMode;
	readonly liveryHex: string;
	readonly upgradeTier?: number;
	readonly prevPoses: readonly PoseSlot[];
	readonly currPoses: readonly PoseSlot[];
}): void {
	const {
		viewport,
		meshes,
		session,
		track,
		atmosphere,
		liveryHex,
		upgradeTier = 0,
		prevPoses,
		currPoses
	} = input;
	const nightLights = isNightSceneActive(track, atmosphere);
	const castShadows = viewport.getQualityProfile().directionalShadows;

	disposeAllCanvasMeshes(viewport, meshes);
	meshes.fxPool = createRaceFxPool(viewport.scene);

	meshes.ghostMesh = createCarMesh('#38bdf8', { ghost: true });
	meshes.ghostMesh.group.visible = Boolean(session?.ghostActive);
	viewport.scene.add(meshes.ghostMesh.group);

	if (session) {
		viewport.mountTrack(session.trackIndex, session.definition, atmosphere);
		meshes.racingLineMesh = createRacingLineMesh(
			session.trackIndex,
			session.racingLine,
			session.racingLineEnabled
		);
		viewport.scene.add(meshes.racingLineMesh.mesh);
		mountAiMeshesForSession(viewport, meshes, session, nightLights, castShadows);
		syncSessionPoseSlots(session, prevPoses, currPoses);
		syncStaticAiAndGhostMeshes(meshes, session);
	}

	meshes.carMesh = createCarMesh(liveryHex, { nightLights, castShadows, upgradeTier });
	if (session) {
		meshes.carMesh.updateFromState(session.vehicle);
	}
	viewport.scene.add(meshes.carMesh.group);
	viewport.compile();
}

export function updateInterpolatedSceneMeshes(input: {
	readonly meshes: KerbSceneMeshes;
	readonly session: RaceSession;
	readonly alpha: number;
	readonly prevPoses: readonly PoseSlot[];
	readonly currPoses: readonly PoseSlot[];
	readonly playerScratch: VehicleState;
	readonly aiScratch: VehicleState;
}): VehicleState {
	const renderPlayer = interpolatePoseInto(
		input.prevPoses[0],
		input.currPoses[0],
		input.alpha,
		input.session.vehicle,
		input.playerScratch
	);
	input.meshes.carMesh?.updateFromState(renderPlayer);

	for (
		let i = 0;
		i < input.meshes.aiMeshes.length &&
		i < input.session.aiSlots.length &&
		i + 1 < input.prevPoses.length &&
		i + 1 < input.currPoses.length;
		i += 1
	) {
		const renderAi = interpolatePoseInto(
			input.prevPoses[i + 1],
			input.currPoses[i + 1],
			input.alpha,
			input.session.aiSlots[i].vehicle,
			input.aiScratch
		);
		input.meshes.aiMeshes[i].updateFromState(renderAi);
	}

	if (input.meshes.ghostMesh) {
		input.meshes.ghostMesh.group.visible = input.session.ghostActive;
		if (input.session.ghostActive) {
			input.meshes.ghostMesh.updateFromState(input.session.ghostVehicle);
		}
	}

	return renderPlayer;
}

export function attachKerbCanvasInputListeners(input: {
	readonly canvas: HTMLCanvasElement;
	readonly cameraRig: ChaseCameraRig;
	readonly getSound: () => SoundEngineHandle | null;
	readonly isPaused: () => boolean;
	readonly controls: GameCanvasControls;
	readonly onVisibilityChange: () => void;
}): () => void {
	const detachSurfaceGuards = attachPlaySurfaceGuards(input.canvas);
	const handleGestureUnlock = (): void => input.getSound()?.unlock();
	const handlePausedShortcutKey = (event: KeyboardEvent): void => {
		if (!input.isPaused() || event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
			return;
		}
		if (event.code === 'KeyP') {
			event.preventDefault();
			input.controls.togglePause();
		} else if (event.code === 'KeyM') {
			event.preventDefault();
			input.controls.toggleMute();
		}
	};

	const reducedMotionQuery =
		typeof window !== 'undefined' && typeof window.matchMedia === 'function'
			? window.matchMedia('(prefers-reduced-motion: reduce)')
			: null;
	const syncReducedMotion = (): void =>
		input.cameraRig.setReducedMotion(Boolean(reducedMotionQuery?.matches));
	syncReducedMotion();

	reducedMotionQuery?.addEventListener('change', syncReducedMotion);
	document.addEventListener('visibilitychange', input.onVisibilityChange);
	window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
	window.addEventListener('keydown', handleGestureUnlock, { passive: true });
	window.addEventListener('keydown', handlePausedShortcutKey);

	return () => {
		reducedMotionQuery?.removeEventListener('change', syncReducedMotion);
		detachSurfaceGuards();
		document.removeEventListener('visibilitychange', input.onVisibilityChange);
		window.removeEventListener('pointerdown', handleGestureUnlock);
		window.removeEventListener('keydown', handleGestureUnlock);
		window.removeEventListener('keydown', handlePausedShortcutKey);
	};
}

export function createKerbControlsHandle(input: {
	readonly inputController: {
		setTouchOverride: (
			touch: import('#lib/platform/input/types.js').TouchInputOverride | null
		) => void;
	};
	readonly getSession: () => RaceSession | null;
	readonly getViewport: () => ViewportHandle | null;
	readonly isContextLost: () => boolean;
	readonly meshes: KerbSceneMeshes;
	readonly accumulator: FixedStepAccumulator;
	readonly cameraRig: ChaseCameraRig;
	readonly hud: HudState;
	readonly prevPoses: readonly PoseSlot[];
	readonly currPoses: readonly PoseSlot[];
	readonly getSound: () => SoundEngineHandle | null;
	readonly syncHudNow: (dt?: number) => void;
	readonly onResetCar?: () => void;
	readonly onShiftUp?: () => void;
	readonly onShiftDown?: () => void;
	readonly onSetRewindHeld?: (held: boolean) => void;
	readonly onPauseToggle?: () => void;
	readonly onMuteToggle?: () => void;
	readonly onSessionFinish?: (
		summary: import('#lib/games/kerb-racing/game/hud-state.svelte.js').SessionResultSummary
	) => void;
}): GameCanvasControls {
	return {
		isContextLost: input.isContextLost,
		togglePause: () => input.onPauseToggle?.(),
		restart: () => {
			const session = input.getSession();
			const viewport = input.getViewport();
			if (!session || !viewport || !input.meshes.carMesh) return;
			session.restart(session.mode === 'time-trial');
			input.accumulator.reset();
			syncSessionPoseSlots(session, input.prevPoses, input.currPoses);
			input.meshes.fxPool?.clear();
			input.meshes.carMesh.updateFromState(session.vehicle);
			syncStaticAiAndGhostMeshes(input.meshes, session);
			input.cameraRig.snapToVehicle(viewport.camera, session.vehicle);
			input.hud.clearBanner();
			input.syncHudNow(0);
		},
		toggleMute: () => {
			input.getSound()?.unlock();
			input.onMuteToggle?.();
		},
		finishEarly: () => {
			const session = input.getSession();
			if (session) input.onSessionFinish?.(buildSessionResultSummary(session));
		},
		cycleCamera: () => {
			input.hud.cameraMode = input.cameraRig.cycleMode();
		},
		setTouchInput: (touch) => input.inputController.setTouchOverride(touch),
		resetCar: () => input.onResetCar?.(),
		shiftUp: () => input.onShiftUp?.(),
		shiftDown: () => input.onShiftDown?.(),
		setRewindHeld: (held) => input.onSetRewindHeld?.(held),
		loadGhostSamples: (samples) => {
			input.getSession()?.ghostRecorder.loadBestSamples(samples);
		},
		getRenderMetrics: () => input.getViewport()?.getInfo() ?? null
	};
}

export interface CanvasTrackSyncState {
	activeSessionKey: string;
	activeTrackDirKey: string;
	activeLiveryHex: string;
	session: RaceSession | null;
}

export function buildRaceSessionKey(
	track: TrackDefinition,
	mode: SessionMode,
	raceConfig?: Partial<RaceConfig>
): string {
	const dir = raceConfig?.direction ?? 'forward';
	const laps = raceConfig?.laps ?? track.targetLaps;
	const ai = raceConfig?.aiDifficulty ?? 'club';
	const rivals = raceConfig?.gridRivals ?? Math.max(1, track.gridSize - 1);
	const tx = raceConfig?.transmission ?? 'auto';
	return `${track.id}:${dir}:${mode}:${laps}:${ai}:${rivals}:${tx}`;
}

export function reconcileCanvasTrackAndLivery(input: {
	readonly viewport: ViewportHandle;
	readonly meshes: KerbSceneMeshes;
	readonly state: CanvasTrackSyncState;
	readonly track: TrackDefinition;
	readonly mode: SessionMode;
	readonly tuning: VehicleTuning;
	readonly atmosphere: TrackAtmosphereMode;
	readonly liveryHex: string;
	readonly upgradeTier?: number;
	readonly raceConfig?: Partial<RaceConfig>;
	readonly prevPoses: readonly PoseSlot[];
	readonly currPoses: readonly PoseSlot[];
	readonly accumulator: FixedStepAccumulator;
	readonly hud: HudState;
	readonly cameraRig: ChaseCameraRig;
	readonly syncHudNow: (dt?: number) => void;
}): void {
	const {
		viewport,
		meshes,
		state,
		track,
		mode,
		tuning,
		atmosphere,
		liveryHex,
		upgradeTier = 0,
		raceConfig,
		prevPoses,
		currPoses,
		accumulator,
		hud,
		cameraRig,
		syncHudNow
	} = input;
	const dir = raceConfig?.direction ?? 'forward';
	const trackDirKey = `${track.id}:${dir}`;
	const sessionKey = buildRaceSessionKey(track, mode, raceConfig);
	const racingLineVisible = raceConfig?.racingLineEnabled ?? true;
	const nightLights = isNightSceneActive(track, atmosphere);
	const castShadows = viewport.getQualityProfile().directionalShadows;

	if (state.activeSessionKey !== sessionKey) {
		const trackChanged = state.activeTrackDirKey !== trackDirKey;
		state.activeSessionKey = sessionKey;
		state.activeTrackDirKey = trackDirKey;
		disposeAiMeshesInScene(viewport, meshes);
		meshes.fxPool?.clear();
		state.session = new RaceSession(track, tuning, mode, liveryHex, raceConfig);
		syncSessionPoseSlots(state.session, prevPoses, currPoses);
		if (trackChanged || !meshes.racingLineMesh) {
			if (meshes.racingLineMesh) {
				viewport.scene.remove(meshes.racingLineMesh.mesh);
				meshes.racingLineMesh.dispose();
				meshes.racingLineMesh = null;
			}
			viewport.mountTrack(state.session.trackIndex, state.session.definition, atmosphere);
			meshes.racingLineMesh = createRacingLineMesh(
				state.session.trackIndex,
				state.session.racingLine,
				racingLineVisible
			);
			viewport.scene.add(meshes.racingLineMesh.mesh);
		} else {
			viewport.setAtmosphere(state.session.definition, atmosphere);
			meshes.racingLineMesh.setVisible(racingLineVisible);
		}
		mountAiMeshesForSession(viewport, meshes, state.session, nightLights, castShadows);
		accumulator.reset();
		hud.clearBanner();
		cameraRig.snapToVehicle(viewport.camera, state.session.vehicle);
		syncHudNow(0);
	} else {
		state.session?.setTuning(tuning);
		state.session?.setPlayerLivery(liveryHex);
		viewport.setAtmosphere(state.session?.definition ?? track, atmosphere);
		meshes.racingLineMesh?.setVisible(racingLineVisible);
		for (let i = 0; i < meshes.aiMeshes.length; i += 1) {
			meshes.aiMeshes[i].setNightLights(nightLights);
		}
	}

	const visualKey = `${liveryHex}:t${upgradeTier}`;
	if (state.activeLiveryHex !== visualKey || !meshes.carMesh) {
		state.activeLiveryHex = visualKey;
		syncPlayerCarMeshLivery(
			viewport,
			meshes,
			state.session,
			liveryHex,
			nightLights,
			castShadows,
			upgradeTier
		);
	} else {
		meshes.carMesh.setNightLights(nightLights);
	}
}
