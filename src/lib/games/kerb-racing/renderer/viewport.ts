import * as THREE from 'three';
import {
	buildTrackMeshes,
	type TrackMeshHandle
} from '#lib/games/kerb-racing/renderer/track-mesh.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

export interface ViewportHandle {
	readonly scene: THREE.Scene;
	readonly camera: THREE.PerspectiveCamera;
	mountTrack: (index: TrackSpatialIndex, definition: TrackDefinition) => void;
	resize: (width: number, height: number) => void;
	render: () => void;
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
		color: '#111827',
		roughness: 0.92,
		metalness: 0.05
	});
	geometries.push(groundGeo);
	materials.push(groundMat);

	const ground = new THREE.Mesh(groundGeo, groundMat);
	ground.rotation.x = -Math.PI / 2;
	ground.receiveShadow = true;
	stage.add(ground);

	const grid = new THREE.GridHelper(220, 44, '#38bdf8', '#1e293b');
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
export function createViewport(canvas: HTMLCanvasElement): ViewportHandle {
	const stageGeometries: THREE.BufferGeometry[] = [];
	const stageMaterials: THREE.Material[] = [];

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		powerPreference: 'high-performance'
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;

	const scene = new THREE.Scene();
	scene.background = new THREE.Color('#090f1c');
	scene.fog = new THREE.Fog('#090f1c', 110, 420);

	const initialWidth = canvas.clientWidth || window.innerWidth || 1280;
	const initialHeight = canvas.clientHeight || window.innerHeight || 720;
	const camera = new THREE.PerspectiveCamera(60, initialWidth / initialHeight, 0.2, 1200);
	camera.position.set(10, 11, 24);
	camera.lookAt(-2, 0, -4);

	const hemiLight = new THREE.HemisphereLight('#bae6fd', '#0f172a', 1.0);
	scene.add(hemiLight);

	const sunLight = new THREE.DirectionalLight('#fff7ed', 2.2);
	sunLight.position.set(55, 90, 40);
	sunLight.castShadow = true;
	sunLight.shadow.mapSize.set(1024, 1024);
	sunLight.shadow.camera.near = 10;
	sunLight.shadow.camera.far = 360;
	sunLight.shadow.camera.left = -180;
	sunLight.shadow.camera.right = 180;
	sunLight.shadow.camera.top = 180;
	sunLight.shadow.camera.bottom = -180;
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

	const mountTrack = (index: TrackSpatialIndex, definition: TrackDefinition): void => {
		clearCalibrationStage();
		if (activeTrack) {
			scene.remove(activeTrack.group);
			activeTrack.dispose();
			activeTrack = null;
		}

		scene.background = new THREE.Color(definition.palette.sky);
		scene.fog = new THREE.Fog(definition.palette.fog, 140, 480);

		hemiLight.color.set(definition.lighting.hemiSky);
		hemiLight.groundColor.set(definition.lighting.hemiGround);
		hemiLight.intensity = definition.lighting.hemiIntensity;
		sunLight.color.set(definition.lighting.sunColor);
		sunLight.intensity = definition.lighting.sunIntensity;
		sunLight.position.set(
			definition.lighting.sunPosition[0],
			definition.lighting.sunPosition[1],
			definition.lighting.sunPosition[2]
		);

		activeTrack = buildTrackMeshes(index, definition);
		scene.add(activeTrack.group);
	};

	const resize = (width: number, height: number): void => {
		const safeWidth = Math.max(1, Math.floor(width));
		const safeHeight = Math.max(1, Math.floor(height));
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(safeWidth, safeHeight, false);
		camera.aspect = safeWidth / safeHeight;
		camera.updateProjectionMatrix();
	};

	resize(initialWidth, initialHeight);

	let resizeObserver: ResizeObserver | null = null;
	const observedTarget = canvas.parentElement ?? canvas;
	if (typeof ResizeObserver !== 'undefined') {
		resizeObserver = new ResizeObserver((entries) => {
			const entry = entries[0];
			if (!entry) return;
			resize(entry.contentRect.width, entry.contentRect.height);
		});
		resizeObserver.observe(observedTarget);
	}

	let disposed = false;

	const render = (): void => {
		if (disposed) return;
		renderer.render(scene, camera);
	};

	const dispose = (): void => {
		if (disposed) return;
		disposed = true;
		resizeObserver?.disconnect();
		resizeObserver = null;

		clearCalibrationStage();
		if (activeTrack) {
			scene.remove(activeTrack.group);
			activeTrack.dispose();
			activeTrack = null;
		}
		scene.clear();
		renderer.dispose();
	};

	return {
		scene,
		camera,
		mountTrack,
		resize,
		render,
		dispose
	};
}
