import * as THREE from 'three';

export interface ViewportHandle {
	readonly scene: THREE.Scene;
	readonly camera: THREE.PerspectiveCamera;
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

	// Stylized calibration kerb strip previewing motorsport apex kerbs
	const kerbGeo = new THREE.BoxGeometry(1.6, 0.14, 2.2);
	const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.65 });
	const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
	geometries.push(kerbGeo);
	materials.push(redMat, whiteMat);

	for (let i = 0; i < 12; i += 1) {
		const block = new THREE.Mesh(kerbGeo, i % 2 === 0 ? redMat : whiteMat);
		const t = i - 5.5;
		block.position.set(Math.sin(t * 0.12) * 4 - 6, 0.07, -t * 2.3);
		block.rotation.y = Math.cos(t * 0.12) * 0.12;
		block.castShadow = true;
		block.receiveShadow = true;
		stage.add(block);
	}

	return stage;
}

/**
 * Creates and manages the Three.js WebGLRenderer, scene, lighting, camera,
 * ResizeObserver, and explicit GPU resource disposal.
 */
export function createViewport(canvas: HTMLCanvasElement): ViewportHandle {
	const geometries: THREE.BufferGeometry[] = [];
	const materials: THREE.Material[] = [];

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
	scene.fog = new THREE.Fog('#090f1c', 90, 320);

	const initialWidth = canvas.clientWidth || window.innerWidth || 1280;
	const initialHeight = canvas.clientHeight || window.innerHeight || 720;
	const camera = new THREE.PerspectiveCamera(60, initialWidth / initialHeight, 0.2, 1200);
	camera.position.set(10, 11, 24);
	camera.lookAt(-2, 0, -4);

	const hemiLight = new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.95);
	scene.add(hemiLight);

	const sunLight = new THREE.DirectionalLight('#fff7ed', 2.2);
	sunLight.position.set(35, 55, 28);
	sunLight.castShadow = true;
	sunLight.shadow.mapSize.set(1024, 1024);
	scene.add(sunLight);

	const calibrationStage = buildCalibrationStage(geometries, materials);
	scene.add(calibrationStage);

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

		for (const geometry of geometries) {
			geometry.dispose();
		}
		for (const material of materials) {
			material.dispose();
		}
		scene.clear();
		renderer.dispose();
	};

	return {
		scene,
		camera,
		resize,
		render,
		dispose
	};
}
