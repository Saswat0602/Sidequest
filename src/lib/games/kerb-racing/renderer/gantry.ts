import * as THREE from 'three';
import type { SplineSample } from '#lib/games/kerb-racing/track/spline.js';

export const GANTRY_LIGHT_COUNT = 5;

const LIGHT_OFF_HEX = 0x262624;
const LIGHT_ON_HEX = 0xdc2626;

export interface StartGantryHandle {
	readonly group: THREE.Group;
	setLightsLit: (count: number) => void;
	dispose: () => void;
}

/**
 * Builds the Start/Finish overhead gantry with 5 physical red launch-light pods
 * facing the approaching starting grid and explicit GPU resource disposal.
 */
export function buildStartGantryWithLights(
	startSample: SplineSample,
	roadHalfWidth: number,
	gantryMat: THREE.Material,
	checkerMat: THREE.Material,
	barrierHalfWidth = roadHalfWidth + 5.5
): StartGantryHandle {
	const group = new THREE.Group();
	group.name = 'start-finish-gantry';

	const yaw = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);
	const slopePitch = Math.asin(Math.max(-0.5, Math.min(0.5, startSample.tangent.y)));
	group.position.set(startSample.position.x, startSample.position.y, startSample.position.z);
	group.rotation.y = yaw;

	const geometries: THREE.BufferGeometry[] = [];
	const materials: THREE.Material[] = [];

	// Seat gantry posts cleanly outside the outer barrier wall, never on driveable kerbs/runoff.
	const postSpan = barrierHalfWidth + 0.65;
	const postGeo = new THREE.BoxGeometry(0.6, 6.6, 0.6);
	const beamGeo = new THREE.BoxGeometry(postSpan * 2 + 0.8, 0.7, 0.7);
	const bannerGeo = new THREE.PlaneGeometry(roadHalfWidth * 2, 1.35);
	const lineGeo = new THREE.PlaneGeometry(roadHalfWidth * 2, 1.8);
	const housingGeo = new THREE.BoxGeometry(4.6, 0.78, 0.42);
	const podGeo = new THREE.CircleGeometry(0.24, 14);
	geometries.push(postGeo, beamGeo, bannerGeo, lineGeo, housingGeo, podGeo);

	const housingMat = new THREE.MeshLambertMaterial({ color: '#141413' });
	materials.push(housingMat);

	const leftPost = new THREE.Mesh(postGeo, gantryMat);
	leftPost.position.set(-postSpan, 2.9, 0);
	leftPost.castShadow = true;

	const rightPost = new THREE.Mesh(postGeo, gantryMat);
	rightPost.position.set(postSpan, 2.9, 0);
	rightPost.castShadow = true;

	const beam = new THREE.Mesh(beamGeo, gantryMat);
	beam.position.set(0, 6.0, 0);
	beam.castShadow = true;

	const frontBanner = new THREE.Mesh(bannerGeo, checkerMat);
	frontBanner.position.set(0, 5.5, 0.37);

	const backBanner = new THREE.Mesh(bannerGeo, checkerMat);
	backBanner.position.set(0, 5.5, -0.37);
	backBanner.rotation.y = Math.PI;

	const finishLine = new THREE.Mesh(lineGeo, checkerMat);
	finishLine.rotation.order = 'XYZ';
	finishLine.rotation.x = -Math.PI / 2 + slopePitch;
	finishLine.position.set(0, 0.038, 0);
	finishLine.renderOrder = 2;
	finishLine.receiveShadow = true;

	const housing = new THREE.Mesh(housingGeo, housingMat);
	housing.position.set(0, 4.95, 0.34);

	const podMaterials: THREE.MeshBasicMaterial[] = [];
	const lightGroup = new THREE.Group();
	lightGroup.name = 'start-gantry-lights';
	for (let i = 0; i < GANTRY_LIGHT_COUNT; i += 1) {
		const podMat = new THREE.MeshBasicMaterial({ color: LIGHT_OFF_HEX });
		materials.push(podMat);
		podMaterials.push(podMat);

		const pod = new THREE.Mesh(podGeo, podMat);
		pod.position.set((i - 2) * 0.84, 4.95, 0.57);
		lightGroup.add(pod);
	}

	group.add(leftPost, rightPost, beam, frontBanner, backBanner, finishLine, housing, lightGroup);

	let lastLitCount = 0;
	const setLightsLit = (count: number): void => {
		const clamped = Math.max(0, Math.min(GANTRY_LIGHT_COUNT, Math.floor(count)));
		if (clamped === lastLitCount) return;
		lastLitCount = clamped;
		for (let i = 0; i < GANTRY_LIGHT_COUNT; i += 1) {
			podMaterials[i].color.setHex(i < clamped ? LIGHT_ON_HEX : LIGHT_OFF_HEX);
		}
	};

	const dispose = (): void => {
		for (const geo of geometries) geo.dispose();
		for (const mat of materials) mat.dispose();
	};

	return { group, setLightsLit, dispose };
}
