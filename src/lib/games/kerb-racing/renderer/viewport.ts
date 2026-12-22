import * as THREE from 'three';
import type { TrackAtmosphereMode } from '#lib/games/kerb-racing/progression/types.js';
import {
	getRenderQualityProfile,
	type RenderQualityProfile,
	type RenderQualityTier
} from '#lib/games/kerb-racing/renderer/quality.js';
import {
	buildTrackMeshes,
	type TrackMeshHandle
} from '#lib/games/kerb-racing/renderer/track-mesh.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import {
	guardGameCallback,
	type RuntimeFailureHandler
} from '#lib/platform/engine/runtime-recovery.js';

export interface ViewportPerfInfo {
	readonly drawCalls: number;
	readonly geometries: number;
	readonly textures: number;
}

export interface ViewportCallbacks {
	readonly quality?: RenderQualityTier;
	readonly onContextLost?: () => void;
	readonly onContextRestored?: () => void;
	readonly onRuntimeError?: RuntimeFailureHandler;
}

export interface ViewportHandle {
	readonly scene: THREE.Scene;
	readonly camera: THREE.PerspectiveCamera;
	mountTrack: (
		index: TrackSpatialIndex,
		definition: TrackDefinition,
		atmosphere?: TrackAtmosphereMode
	) => void;
	setAtmosphere: (definition: TrackDefinition, atmosphere: TrackAtmosphereMode) => void;
	setGantryLights: (count: number) => void;
	resize: (width: number, height: number) => void;
	render: () => void;
	compile: () => void;
	isContextLost: () => boolean;
	getQualityProfile: () => RenderQualityProfile;
	getInfo: () => ViewportPerfInfo;
	dispose: () => void;
}

function buildCalibrationStage(
	geometries: THREE.BufferGeometry[],
	materials: THREE.Material[]
): THREE.Group {
	const stage = new THREE.Group();
	stage.name = 'phase1-calibration-stage';

	const groundGeo = new THREE.PlaneGeometry(400, 400);
	const groundMat = new THREE.MeshStandardMaterial({
		color: '#181816',
		roughness: 0.92,
		metalness: 0.05
	});
	geometries.push(groundGeo);
	materials.push(groundMat);

	const ground = new THREE.Mesh(groundGeo, groundMat);
	ground.rotation.x = -Math.PI / 2;
	ground.receiveShadow = true;
	stage.add(ground);

	const grid = new THREE.GridHelper(220, 44, '#8a8a83', '#2c2c28');
	grid.position.y = 0.02;
	geometries.push(grid.geometry);
	if (Array.isArray(grid.material)) {
		materials.push(...grid.material);
	} else {
		materials.push(grid.material);
	}
	stage.add(grid);

	return stage;
}

/**
 * Creates and manages the Three.js WebGLRenderer, scene, lighting, camera,
 * ResizeObserver, track scene mounting, and explicit GPU resource disposal.
 */
export function createViewport(
	canvas: HTMLCanvasElement,
	callbacks: ViewportCallbacks = {}
): ViewportHandle {
	const quality = getRenderQualityProfile(callbacks.quality);
	const stageGeometries: THREE.BufferGeometry[] = [];
	const stageMaterials: THREE.Material[] = [];

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: quality.tier !== 'low',
		powerPreference: 'high-performance'
	});
	renderer.setPixelRatio(getCappedDevicePixelRatio(quality.maxDpr));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.shadowMap.enabled = quality.directionalShadows;
	if (quality.directionalShadows) {
		renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	}

	const scene = new THREE.Scene();
	scene.background = new THREE.Color('#141413');
	scene.fog = new THREE.Fog('#141413', 110, 420);

	const initialWidth = canvas.clientWidth || window.innerWidth || 1280;
	const initialHeight = canvas.clientHeight || window.innerHeight || 720;
	const camera = new THREE.PerspectiveCamera(60, initialWidth / initialHeight, 0.2, 1200);
	camera.position.set(10, 11, 24);
	camera.lookAt(-2, 0, -4);

	const hemiLight = new THREE.HemisphereLight('#e6e6e1', '#1c1c1a', 1.0);
	scene.add(hemiLight);

	const sunLight = new THREE.DirectionalLight('#fff7ed', 2.2);
	sunLight.position.set(55, 90, 40);
	sunLight.castShadow = quality.directionalShadows;
	if (quality.directionalShadows) {
		sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
		sunLight.shadow.camera.near = 10;
		sunLight.shadow.camera.far = 360;
		sunLight.shadow.camera.left = -180;
		sunLight.shadow.camera.right = 180;
		sunLight.shadow.camera.top = 180;
		sunLight.shadow.camera.bottom = -180;
	}
	scene.add(sunLight);

	let calibrationStage: THREE.Group | null = buildCalibrationStage(stageGeometries, stageMaterials);
	scene.add(calibrationStage);

	let activeTrack: TrackMeshHandle | null = null;

	const clearCalibrationStage = (): void => {
		if (!calibrationStage) return;
		scene.remove(calibrationStage);
		for (const geo of stageGeometries) geo.dispose();
		for (const mat of stageMaterials) mat.dispose();
		stageGeometries.length = 0;
		stageMaterials.length = 0;
		calibrationStage = null;
	};

	const applyLightingAndSky = (
		definition: TrackDefinition,
		atmosphere: TrackAtmosphereMode
	): void => {
		const useDayOverride = atmosphere === 'day' && definition.lighting.night;
		const useNightOverride = atmosphere === 'night' && !definition.lighting.night;

		if (useDayOverride) {
			scene.background = new THREE.Color('#a8c5e2');
			scene.fog = new THREE.Fog('#d8e6f3', 150, 500);
			hemiLight.color.set('#f8fafc');
			hemiLight.groundColor.set('#2c333a');
			hemiLight.intensity = 1.05;
			sunLight.color.set('#fffbeb');
			sunLight.intensity = 2.05;
			renderer.toneMappingExposure = 1.05;
		} else if (useNightOverride) {
			scene.background = new THREE.Color('#0c0d10');
			scene.fog = new THREE.Fog('#13151b', 120, 430);
			hemiLight.color.set('#9bb0c9');
			hemiLight.groundColor.set('#141518');
			hemiLight.intensity = 0.82;
			sunLight.color.set('#dbe4f0');
			sunLight.intensity = 1.05;
			renderer.toneMappingExposure = 1.1;
		} else {
			scene.background = new THREE.Color(definition.palette.sky);
			scene.fog = new THREE.Fog(definition.palette.fog, 140, 480);
			hemiLight.color.set(definition.lighting.hemiSky);
			hemiLight.groundColor.set(definition.lighting.hemiGround);
			hemiLight.intensity = definition.lighting.hemiIntensity;
			sunLight.color.set(definition.lighting.sunColor);
			sunLight.intensity = definition.lighting.sunIntensity;
			renderer.toneMappingExposure = 1.05;
		}

		sunLight.position.set(
			definition.lighting.sunPosition[0],
			definition.lighting.sunPosition[1],
			definition.lighting.sunPosition[2]
		);
	};

	const mountTrack = (
		index: TrackSpatialIndex,
		definition: TrackDefinition,
		atmosphere: TrackAtmosphereMode = 'auto'
	): void => {
		clearCalibrationStage();
		if (activeTrack) {
			scene.remove(activeTrack.group);
			activeTrack.dispose();
			activeTrack = null;
		}
		if (sunLight.shadow.map) {
			sunLight.shadow.map.dispose();
			sunLight.shadow.map = null;
		}

		applyLightingAndSky(definition, atmosphere);
		activeTrack = buildTrackMeshes(index, definition, {
			anisotropy: quality.textureAnisotropy,
			receiveShadows: quality.directionalShadows
		});
		scene.add(activeTrack.group);
		if (!disposed && !contextLost) {
			renderer.compile(scene, camera);
		}
	};

	const setAtmosphere = (definition: TrackDefinition, atmosphere: TrackAtmosphereMode): void => {
		if (disposed || !activeTrack) return;
		applyLightingAndSky(definition, atmosphere);
	};

	const resize = (width: number, height: number): void => {
		const safeWidth = Math.max(1, Math.floor(width));
		const safeHeight = Math.max(1, Math.floor(height));
		renderer.setPixelRatio(getCappedDevicePixelRatio(quality.maxDpr));
		renderer.setSize(safeWidth, safeHeight, false);
		camera.aspect = safeWidth / safeHeight;
		camera.updateProjectionMatrix();
	};

	resize(initialWidth, initialHeight);

	let resizeObserver: ResizeObserver | null = null;
	const observedTarget = canvas.parentElement ?? canvas;
	if (typeof ResizeObserver !== 'undefined') {
		resizeObserver = new ResizeObserver(
			guardGameCallback((entries: ResizeObserverEntry[]) => {
				const entry = entries[0];
				if (!entry) return;
				resize(entry.contentRect.width, entry.contentRect.height);
			}, callbacks.onRuntimeError)
		);
		resizeObserver.observe(observedTarget);
	}

	const handleWindowResize = guardGameCallback<Event>((): void => {
		resize(
			observedTarget.clientWidth || window.innerWidth || initialWidth,
			observedTarget.clientHeight || window.innerHeight || initialHeight
		);
	}, callbacks.onRuntimeError);
	window.addEventListener('resize', handleWindowResize, { passive: true });
	window.addEventListener('orientationchange', handleWindowResize, { passive: true });

	let disposed = false;
	let contextLost = false;

	const handleContextLost = (event: Event): void => {
		event.preventDefault();
		if (disposed || contextLost) return;
		contextLost = true;
		callbacks.onContextLost?.();
	};

	const handleContextRestored = (): void => {
		if (disposed) return;
		contextLost = false;
		callbacks.onContextRestored?.();
	};

	canvas.addEventListener('webglcontextlost', handleContextLost, false);
	canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

	const render = (): void => {
		if (disposed || contextLost) return;
		renderer.render(scene, camera);
	};

	const compile = (): void => {
		if (disposed || contextLost) return;
		renderer.compile(scene, camera);
	};

	const dispose = (): void => {
		if (disposed) return;
		disposed = true;
		window.removeEventListener('resize', handleWindowResize);
		window.removeEventListener('orientationchange', handleWindowResize);
		canvas.removeEventListener('webglcontextlost', handleContextLost, false);
		canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
		resizeObserver?.disconnect();
		resizeObserver = null;

		clearCalibrationStage();
		if (activeTrack) {
			scene.remove(activeTrack.group);
			activeTrack.dispose();
			activeTrack = null;
		}
		if (sunLight.shadow.map) {
			sunLight.shadow.map.dispose();
			sunLight.shadow.map = null;
		}
		sunLight.dispose();
		hemiLight.dispose();
		scene.clear();
		renderer.renderLists.dispose();
		renderer.dispose();
	};

	return {
		scene,
		camera,
		mountTrack,
		setAtmosphere,
		setGantryLights: (count: number) => activeTrack?.setGantryLights(count),
		resize,
		render,
		compile,
		isContextLost: () => contextLost,
		getQualityProfile: () => quality,
		getInfo: () => ({
			drawCalls: renderer.info.render.calls,
			geometries: renderer.info.memory.geometries,
			textures: renderer.info.memory.textures
		}),
		dispose
	};
}
