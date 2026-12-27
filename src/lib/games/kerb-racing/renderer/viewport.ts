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
import { guardGameCallback } from '#lib/platform/engine/runtime-recovery.js';
import {
	observeWebGLContext,
	type WebGLContextCallbacks
} from '#lib/platform/engine/webgl-context.js';

export interface ViewportPerfInfo {
	readonly drawCalls: number;
	readonly geometries: number;
	readonly textures: number;
}

export interface ViewportCallbacks extends WebGLContextCallbacks {
	readonly quality?: RenderQualityTier;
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
	const webglContext = observeWebGLContext(canvas, callbacks);
	let disposed = false;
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
	scene.add(sunLight.target);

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

	const fitSunShadowToTrack = (index: TrackSpatialIndex, definition: TrackDefinition): void => {
		let minX = Infinity;
		let maxX = -Infinity;
		let minY = Infinity;
		let maxY = -Infinity;
		let minZ = Infinity;
		let maxZ = -Infinity;
		const pad = index.barrierHalfWidth + 14;
		for (let i = 0; i < 64; i += 1) {
			const s = index.spline.sampleAt(i / 64);
			if (s.position.x < minX) minX = s.position.x;
			if (s.position.x > maxX) maxX = s.position.x;
			if (s.position.y < minY) minY = s.position.y;
			if (s.position.y > maxY) maxY = s.position.y;
			if (s.position.z < minZ) minZ = s.position.z;
			if (s.position.z > maxZ) maxZ = s.position.z;
		}
		const cx = (minX + maxX) * 0.5;
		const cy = (minY + maxY) * 0.5;
		const cz = (minZ + maxZ) * 0.5;
		sunLight.target.position.set(cx, cy, cz);
		sunLight.target.updateMatrixWorld();

		const [sx, sy, sz] = definition.lighting.sunPosition;
		sunLight.position.set(cx + sx, cy + Math.max(sy, 110), cz + sz);
		sunLight.updateMatrixWorld();

		if (!quality.directionalShadows) return;
		const lightWorld = new THREE.Matrix4()
			.lookAt(sunLight.position, sunLight.target.position, new THREE.Vector3(0, 1, 0))
			.setPosition(sunLight.position);
		const invLight = lightWorld.invert();
		const corner = new THREE.Vector3();
		let lMinX = Infinity;
		let lMaxX = -Infinity;
		let lMinY = Infinity;
		let lMaxY = -Infinity;
		let lMinZ = Infinity;
		let lMaxZ = -Infinity;
		for (const x of [minX - pad, maxX + pad]) {
			for (const y of [minY - 6, maxY + 24]) {
				for (const z of [minZ - pad, maxZ + pad]) {
					corner.set(x, y, z).applyMatrix4(invLight);
					if (corner.x < lMinX) lMinX = corner.x;
					if (corner.x > lMaxX) lMaxX = corner.x;
					if (corner.y < lMinY) lMinY = corner.y;
					if (corner.y > lMaxY) lMaxY = corner.y;
					if (corner.z < lMinZ) lMinZ = corner.z;
					if (corner.z > lMaxZ) lMaxZ = corner.z;
				}
			}
		}
		const cam = sunLight.shadow.camera;
		cam.left = lMinX - 8;
		cam.right = lMaxX + 8;
		cam.bottom = lMinY - 8;
		cam.top = lMaxY + 8;
		cam.near = Math.max(1, -lMaxZ - 20);
		cam.far = Math.max(cam.near + 50, -lMinZ + 40);
		cam.updateProjectionMatrix();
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
			scene.background = new THREE.Color('#121211');
			scene.fog = new THREE.Fog('#171715', 120, 430);
			hemiLight.color.set('#d4d4ce');
			hemiLight.groundColor.set('#1a1a18');
			hemiLight.intensity = 0.85;
			sunLight.color.set('#f4f4f1');
			sunLight.intensity = 1.15;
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
	};

	let activeTrackIndex: TrackSpatialIndex | null = null;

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

		activeTrackIndex = index;
		applyLightingAndSky(definition, atmosphere);
		fitSunShadowToTrack(index, definition);
		activeTrack = buildTrackMeshes(index, definition, {
			anisotropy: quality.textureAnisotropy,
			receiveShadows: quality.directionalShadows
		});
		scene.add(activeTrack.group);
		if (!disposed && !webglContext.isLost()) {
			renderer.compile(scene, camera);
		}
	};

	const setAtmosphere = (definition: TrackDefinition, atmosphere: TrackAtmosphereMode): void => {
		if (disposed || !activeTrack) return;
		applyLightingAndSky(definition, atmosphere);
		if (activeTrackIndex) fitSunShadowToTrack(activeTrackIndex, definition);
	};

	const resize = (width: number, height: number): void => {
		if (disposed || webglContext.isLost()) return;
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

	const render = (): void => {
		if (disposed || webglContext.isLost()) return;
		renderer.render(scene, camera);
	};

	const compile = (): void => {
		if (disposed || webglContext.isLost()) return;
		renderer.compile(scene, camera);
	};

	const dispose = (): void => {
		if (disposed) return;
		disposed = true;
		window.removeEventListener('resize', handleWindowResize);
		window.removeEventListener('orientationchange', handleWindowResize);
		webglContext.dispose();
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
		renderer.forceContextLoss();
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
		isContextLost: webglContext.isLost,
		getQualityProfile: () => quality,
		getInfo: () => ({
			drawCalls: renderer.info.render.calls,
			geometries: renderer.info.memory.geometries,
			textures: renderer.info.memory.textures
		}),
		dispose
	};
}
