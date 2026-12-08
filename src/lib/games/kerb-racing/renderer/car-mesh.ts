import * as THREE from 'three';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

export interface CarMeshHandle {
	readonly group: THREE.Group;
	updateFromState: (state: VehicleState) => void;
	dispose: () => void;
}

interface WheelAssembly {
	steerPivot: THREE.Group;
	spinPivot: THREE.Group;
}

function createWheelAssembly(
	tyreGeo: THREE.BufferGeometry,
	rimGeo: THREE.BufferGeometry,
	tyreMat: THREE.Material,
	rimMat: THREE.Material,
	x: number,
	y: number,
	z: number
): WheelAssembly {
	const steerPivot = new THREE.Group();
	steerPivot.position.set(x, y, z);

	const spinPivot = new THREE.Group();
	const tyre = new THREE.Mesh(tyreGeo, tyreMat);
	tyre.rotation.z = Math.PI / 2;
	tyre.castShadow = true;

	const rim = new THREE.Mesh(rimGeo, rimMat);
	rim.rotation.z = Math.PI / 2;

	spinPivot.add(tyre, rim);
	steerPivot.add(spinPivot);
	return { steerPivot, spinPivot };
}

/**
 * Builds a stylized procedural motorsport race car oriented toward -Z,
 * with steering front hubs, spinning tyres, active brake lights, and suspension tilt.
 */
export function createCarMesh(liveryColor = '#ef4444'): CarMeshHandle {
	const group = new THREE.Group();
	group.name = 'race-car';

	const bodyGroup = new THREE.Group();
	group.add(bodyGroup);

	const geometries: THREE.BufferGeometry[] = [];
	const materials: THREE.Material[] = [];

	const primaryMat = new THREE.MeshStandardMaterial({
		color: liveryColor,
		roughness: 0.35,
		metalness: 0.45
	});
	const carbonMat = new THREE.MeshStandardMaterial({
		color: '#111827',
		roughness: 0.6,
		metalness: 0.25
	});
	const canopyMat = new THREE.MeshStandardMaterial({
		color: '#0f172a',
		roughness: 0.15,
		metalness: 0.85
	});
	const accentMat = new THREE.MeshStandardMaterial({
		color: '#f8fafc',
		roughness: 0.4,
		metalness: 0.2
	});
	const tyreMat = new THREE.MeshStandardMaterial({
		color: '#18181b',
		roughness: 0.85,
		metalness: 0.05
	});
	const rimMat = new THREE.MeshStandardMaterial({
		color: '#cbd5e1',
		roughness: 0.35,
		metalness: 0.8
	});
	const brakeLightMat = new THREE.MeshStandardMaterial({
		color: '#7f1d1d',
		emissive: new THREE.Color('#ef4444'),
		emissiveIntensity: 0.25,
		roughness: 0.3
	});
	materials.push(primaryMat, carbonMat, canopyMat, accentMat, tyreMat, rimMat, brakeLightMat);

	const addPart = (
		geo: THREE.BufferGeometry,
		mat: THREE.Material,
		x: number,
		y: number,
		z: number,
		castShadow = true
	): THREE.Mesh => {
		geometries.push(geo);
		const mesh = new THREE.Mesh(geo, mat);
		mesh.position.set(x, y, z);
		mesh.castShadow = castShadow;
		mesh.receiveShadow = true;
		bodyGroup.add(mesh);
		return mesh;
	};

	// Floor & splitter (primary shadow silhouette caster)
	addPart(new THREE.BoxGeometry(1.78, 0.1, 4.25), carbonMat, 0, 0.22, 0, true);
	// Main sculpted monocoque
	addPart(new THREE.BoxGeometry(0.98, 0.34, 4.05), primaryMat, 0, 0.44, 0.05, true);
	// Tapered nose cone
	addPart(new THREE.BoxGeometry(0.76, 0.22, 1.15), primaryMat, 0, 0.38, -1.65, false);
	// Sidepods
	addPart(new THREE.BoxGeometry(0.38, 0.28, 2.05), primaryMat, -0.68, 0.38, 0.22, false);
	addPart(new THREE.BoxGeometry(0.38, 0.28, 2.05), primaryMat, 0.68, 0.38, 0.22, false);
	// Racing stripe & engine cover fin
	addPart(new THREE.BoxGeometry(0.24, 0.04, 2.4), accentMat, 0, 0.63, 0.45, false);
	// Cockpit canopy & roll hoop
	addPart(new THREE.BoxGeometry(0.66, 0.24, 1.15), canopyMat, 0, 0.67, 0.05, false);
	addPart(new THREE.BoxGeometry(0.56, 0.28, 0.22), carbonMat, 0, 0.72, 0.68, false);
	// Front wing
	addPart(new THREE.BoxGeometry(1.9, 0.07, 0.46), carbonMat, 0, 0.22, -2.05, false);
	// Rear wing & endplates
	addPart(new THREE.BoxGeometry(1.76, 0.08, 0.42), primaryMat, 0, 0.96, 1.92, true);
	addPart(new THREE.BoxGeometry(0.06, 0.32, 0.48), carbonMat, -0.88, 0.85, 1.92, false);
	addPart(new THREE.BoxGeometry(0.06, 0.32, 0.48), carbonMat, 0.88, 0.85, 1.92, false);
	addPart(new THREE.BoxGeometry(0.08, 0.42, 0.22), carbonMat, -0.34, 0.72, 1.88, false);
	addPart(new THREE.BoxGeometry(0.08, 0.42, 0.22), carbonMat, 0.34, 0.72, 1.88, false);
	// Active rear brake light bar + rain light
	addPart(new THREE.BoxGeometry(0.54, 0.09, 0.08), brakeLightMat, -0.45, 0.45, 2.08, false);
	addPart(new THREE.BoxGeometry(0.54, 0.09, 0.08), brakeLightMat, 0.45, 0.45, 2.08, false);
	addPart(new THREE.BoxGeometry(0.14, 0.14, 0.08), brakeLightMat, 0, 0.32, 2.12, false);

	const frontTyreGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.32, 18);
	const rearTyreGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.38, 18);
	const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.39, 12);
	geometries.push(frontTyreGeo, rearTyreGeo, rimGeo);

	const fl = createWheelAssembly(frontTyreGeo, rimGeo, tyreMat, rimMat, -0.92, 0.34, -1.38);
	const fr = createWheelAssembly(frontTyreGeo, rimGeo, tyreMat, rimMat, 0.92, 0.34, -1.38);
	const rl = createWheelAssembly(rearTyreGeo, rimGeo, tyreMat, rimMat, -0.94, 0.35, 1.38);
	const rr = createWheelAssembly(rearTyreGeo, rimGeo, tyreMat, rimMat, 0.94, 0.35, 1.38);
	group.add(fl.steerPivot, fr.steerPivot, rl.steerPivot, rr.steerPivot);

	const updateFromState = (state: VehicleState): void => {
		group.position.set(state.x, state.y, state.z);
		group.rotation.y = state.yaw;

		bodyGroup.position.y = state.suspensionHeave;
		bodyGroup.rotation.x = state.pitch;
		bodyGroup.rotation.z = state.roll;

		const visualSteer = -state.steerAngle;
		fl.steerPivot.rotation.y = visualSteer;
		fr.steerPivot.rotation.y = visualSteer;

		const wheelAngle = -state.wheelRotation;
		fl.spinPivot.rotation.x = wheelAngle;
		fr.spinPivot.rotation.x = wheelAngle;
		rl.spinPivot.rotation.x = wheelAngle;
		rr.spinPivot.rotation.x = wheelAngle;

		brakeLightMat.emissiveIntensity = state.brakeApplied > 0.05 ? 3.2 : 0.25;
	};

	const dispose = (): void => {
		for (const geo of geometries) geo.dispose();
		for (const mat of materials) mat.dispose();
	};

	return { group, updateFromState, dispose };
}
