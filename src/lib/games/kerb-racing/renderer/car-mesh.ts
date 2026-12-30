import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleState } from '#lib/games/kerb-racing/physics/types.js';

export interface CarMeshOptions {
	ghost?: boolean;
	nightLights?: boolean;
	castShadows?: boolean;
	upgradeTier?: number;
}

export interface CarMeshHandle {
	readonly group: THREE.Group;
	updateFromState: (state: VehicleState) => void;
	setNightLights: (enabled: boolean) => void;
	dispose: () => void;
}

interface WheelAssembly {
	steerPivot: THREE.Group;
	spinPivot: THREE.Group;
}

interface MaterialGeometryBucket {
	readonly geos: THREE.BufferGeometry[];
	castShadow: boolean;
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;

function getSharedContactShadowTexture(): THREE.CanvasTexture | null {
	if (sharedContactShadowTex) return sharedContactShadowTex;
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;

	const grad = ctx.createRadialGradient(32, 64, 6, 32, 64, 30);
	grad.addColorStop(0, 'rgba(12, 12, 11, 0.58)');
	grad.addColorStop(0.55, 'rgba(12, 12, 11, 0.30)');
	grad.addColorStop(1, 'rgba(12, 12, 11, 0.0)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, 64, 128);

	const tex = new THREE.CanvasTexture(canvas);
	tex.flipY = false;
	tex.colorSpace = THREE.SRGBColorSpace;
	sharedContactShadowTex = tex;
	return tex;
}

function buildColoredCylinder(
	radius: number,
	width: number,
	segments: number,
	colorHex: string
): THREE.BufferGeometry {
	const geo = new THREE.CylinderGeometry(radius, radius, width, segments);
	geo.rotateZ(Math.PI / 2);
	const count = geo.attributes.position.count;
	const colors = new Float32Array(count * 3);
	const color = new THREE.Color(colorHex);
	for (let i = 0; i < count; i += 1) {
		const base = i * 3;
		colors[base] = color.r;
		colors[base + 1] = color.g;
		colors[base + 2] = color.b;
	}
	geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
	return geo;
}

function buildMergedWheelGeometry(
	tyreRadius: number,
	tyreWidth: number,
	rimWidth: number
): THREE.BufferGeometry {
	const tyreGeo = buildColoredCylinder(tyreRadius, tyreWidth, 18, '#18181b');
	const rimGeo = buildColoredCylinder(0.2, rimWidth, 12, '#cbd5e1');
	const merged = mergeGeometries([tyreGeo, rimGeo], false);
	if (merged) {
		tyreGeo.dispose();
		rimGeo.dispose();
		return merged;
	}
	rimGeo.dispose();
	return tyreGeo;
}

function createWheelAssembly(
	wheelGeo: THREE.BufferGeometry,
	wheelMat: THREE.Material,
	x: number,
	y: number,
	z: number,
	castShadow: boolean
): WheelAssembly {
	const steerPivot = new THREE.Group();
	steerPivot.position.set(x, y, z);

	const spinPivot = new THREE.Group();
	const wheelMesh = new THREE.Mesh(wheelGeo, wheelMat);
	wheelMesh.castShadow = castShadow;

	spinPivot.add(wheelMesh);
	steerPivot.add(spinPivot);
	return { steerPivot, spinPivot };
}

function queueChassisPart(
	buckets: Map<THREE.Material, MaterialGeometryBucket>,
	mat: THREE.Material,
	geo: THREE.BufferGeometry,
	x: number,
	y: number,
	z: number,
	castShadow = false
): void {
	geo.translate(x, y, z);
	let bucket = buckets.get(mat);
	if (!bucket) {
		bucket = { geos: [], castShadow: false };
		buckets.set(mat, bucket);
	}
	bucket.geos.push(geo);
	if (castShadow) bucket.castShadow = true;
}

function flushMergedBuckets(
	buckets: Map<THREE.Material, MaterialGeometryBucket>,
	bodyGroup: THREE.Group,
	geometries: THREE.BufferGeometry[],
	shadowEnabled: boolean
): void {
	for (const [mat, bucket] of buckets.entries()) {
		const finalGeo =
			bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
		if (finalGeo && bucket.geos.length > 1) {
			for (const g of bucket.geos) g.dispose();
			geometries.push(finalGeo);
			const mesh = new THREE.Mesh(finalGeo, mat);
			mesh.castShadow = shadowEnabled && bucket.castShadow;
			mesh.receiveShadow = shadowEnabled;
			bodyGroup.add(mesh);
			continue;
		}
		for (const geo of bucket.geos) {
			geometries.push(geo);
			const mesh = new THREE.Mesh(geo, mat);
			mesh.castShadow = shadowEnabled && bucket.castShadow;
			mesh.receiveShadow = shadowEnabled;
			bodyGroup.add(mesh);
		}
	}
}

/**
 * Builds a stylized procedural motorsport race car oriented toward -Z,
 * merging static chassis sub-geometries by material and tyres+rims per wheel
 * so an 8-car grid cuts GPU draw calls by more than half.
 */
export function createCarMesh(
	liveryColor = '#ef4444',
	options: CarMeshOptions = {}
): CarMeshHandle {
	const isGhost = Boolean(options.ghost);
	const upgradeTier = isGhost ? 0 : Math.max(0, Math.min(3, Math.floor(options.upgradeTier ?? 0)));
	const shadowEnabled = !isGhost && (options.castShadows ?? true);
	const group = new THREE.Group();
	group.name = isGhost ? 'ghost-car' : 'race-car';

	const bodyGroup = new THREE.Group();
	group.add(bodyGroup);

	const geometries: THREE.BufferGeometry[] = [];
	const materials: THREE.Material[] = [];
	const textures: THREE.Texture[] = [];

	const makeMat = (params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => {
		const mat = new THREE.MeshStandardMaterial(
			isGhost
				? {
						...params,
						vertexColors: false,
						color: '#38bdf8',
						emissive: new THREE.Color('#0284c7'),
						emissiveIntensity: 0.35,
						transparent: true,
						opacity: 0.34,
						depthWrite: false
					}
				: params
		);
		materials.push(mat);
		return mat;
	};

	const primaryMat = makeMat({ color: liveryColor, roughness: 0.35, metalness: 0.45 });
	const carbonMat = makeMat({ color: '#111827', roughness: 0.6, metalness: 0.25 });
	const canopyMat = makeMat({ color: '#0f172a', roughness: 0.15, metalness: 0.85 });
	const accentMat = makeMat({ color: '#f8fafc', roughness: 0.4, metalness: 0.2 });
	const wheelMat = makeMat({
		color: '#ffffff',
		roughness: 0.65,
		metalness: 0.3,
		vertexColors: !isGhost
	});
	const brakeLightMat = makeMat({
		color: '#7f1d1d',
		emissive: new THREE.Color('#ef4444'),
		emissiveIntensity: 0.25,
		roughness: 0.3
	});
	const headlightMat = new THREE.MeshStandardMaterial({
		color: '#fefce8',
		emissive: new THREE.Color('#fef9c3'),
		emissiveIntensity: options.nightLights && !isGhost ? 2.6 : 0.2,
		roughness: 0.2
	});
	materials.push(headlightMat);

	const beamMat = new THREE.MeshBasicMaterial({
		color: '#fef3c7',
		transparent: true,
		opacity: 0.16,
		depthWrite: false
	});
	materials.push(beamMat);

	const chassisBuckets = new Map<THREE.Material, MaterialGeometryBucket>();
	const addPart = (
		geo: THREE.BufferGeometry,
		mat: THREE.Material,
		x: number,
		y: number,
		z: number,
		castShadow = false
	): void => {
		queueChassisPart(chassisBuckets, mat, geo, x, y, z, castShadow);
	};

	// Floor & splitter + chassis monocoque + wings + roll hoop
	addPart(new THREE.BoxGeometry(1.78, 0.1, 4.25), carbonMat, 0, 0.22, 0, true);
	addPart(new THREE.BoxGeometry(0.98, 0.34, 4.05), primaryMat, 0, 0.44, 0.05, true);
	addPart(new THREE.BoxGeometry(0.76, 0.22, 1.15), primaryMat, 0, 0.38, -1.65, false);
	addPart(new THREE.BoxGeometry(0.38, 0.28, 2.05), primaryMat, -0.68, 0.38, 0.22, false);
	addPart(new THREE.BoxGeometry(0.38, 0.28, 2.05), primaryMat, 0.68, 0.38, 0.22, false);
	addPart(new THREE.BoxGeometry(0.24, 0.04, 2.4), accentMat, 0, 0.63, 0.45, false);
	addPart(new THREE.BoxGeometry(0.66, 0.24, 1.15), canopyMat, 0, 0.67, 0.05, false);
	addPart(new THREE.BoxGeometry(0.56, 0.28, 0.22), carbonMat, 0, 0.72, 0.68, false);
	addPart(new THREE.BoxGeometry(1.9, 0.07, 0.46), carbonMat, 0, 0.22, -2.05, false);
	addPart(new THREE.BoxGeometry(1.76, 0.08, 0.42), primaryMat, 0, 0.96, 1.92, true);
	addPart(new THREE.BoxGeometry(0.06, 0.32, 0.48), carbonMat, -0.88, 0.85, 1.92, false);
	addPart(new THREE.BoxGeometry(0.06, 0.32, 0.48), carbonMat, 0.88, 0.85, 1.92, false);
	addPart(new THREE.BoxGeometry(0.08, 0.42, 0.22), carbonMat, -0.34, 0.72, 1.88, false);
	addPart(new THREE.BoxGeometry(0.08, 0.42, 0.22), carbonMat, 0.34, 0.72, 1.88, false);
	addPart(new THREE.BoxGeometry(0.54, 0.09, 0.08), brakeLightMat, -0.45, 0.45, 2.08, false);
	addPart(new THREE.BoxGeometry(0.54, 0.09, 0.08), brakeLightMat, 0.45, 0.45, 2.08, false);
	addPart(new THREE.BoxGeometry(0.14, 0.14, 0.08), brakeLightMat, 0, 0.32, 2.12, false);

	if (upgradeTier >= 1) {
		const exhaustMat = makeMat({
			color: upgradeTier >= 3 ? '#f59e0b' : '#cbd5e1',
			roughness: 0.25,
			metalness: 0.85
		});
		addPart(new THREE.BoxGeometry(0.11, 0.09, 0.24), exhaustMat, -0.22, 0.28, 2.12, false);
		addPart(new THREE.BoxGeometry(0.11, 0.09, 0.24), exhaustMat, 0.22, 0.28, 2.12, false);
		if (upgradeTier >= 2) {
			addPart(new THREE.BoxGeometry(1.88, 0.05, 0.24), carbonMat, 0, 1.07, 1.98, false);
			addPart(new THREE.BoxGeometry(0.05, 0.24, 0.3), exhaustMat, -0.94, 1.0, 1.96, false);
			addPart(new THREE.BoxGeometry(0.05, 0.24, 0.3), exhaustMat, 0.94, 1.0, 1.96, false);
		}
		if (upgradeTier >= 3) {
			addPart(new THREE.BoxGeometry(1.96, 0.035, 0.14), exhaustMat, 0, 0.24, -2.14, false);
			addPart(new THREE.BoxGeometry(1.82, 0.03, 0.06), exhaustMat, 0, 1.11, 2.08, false);
		}
	}

	let headlightBeamGroup: THREE.Group | null = null;
	if (!isGhost) {
		addPart(new THREE.BoxGeometry(0.18, 0.07, 0.08), headlightMat, -0.34, 0.36, -2.22, false);
		addPart(new THREE.BoxGeometry(0.18, 0.07, 0.08), headlightMat, 0.34, 0.36, -2.22, false);

		headlightBeamGroup = new THREE.Group();
		const leftBeamGeo = new THREE.ConeGeometry(2.6, 15.0, 12, 1, true);
		leftBeamGeo.translate(0, -7.5, 0);
		leftBeamGeo.rotateX(Math.PI / 2);
		leftBeamGeo.translate(-0.36, 0.28, -2.2);

		const rightBeamGeo = new THREE.ConeGeometry(2.6, 15.0, 12, 1, true);
		rightBeamGeo.translate(0, -7.5, 0);
		rightBeamGeo.rotateX(Math.PI / 2);
		rightBeamGeo.translate(0.36, 0.28, -2.2);

		const mergedBeam = mergeGeometries([leftBeamGeo, rightBeamGeo], false);
		if (mergedBeam) {
			leftBeamGeo.dispose();
			rightBeamGeo.dispose();
			geometries.push(mergedBeam);
			headlightBeamGroup.add(new THREE.Mesh(mergedBeam, beamMat));
		} else {
			geometries.push(leftBeamGeo, rightBeamGeo);
			headlightBeamGroup.add(
				new THREE.Mesh(leftBeamGeo, beamMat),
				new THREE.Mesh(rightBeamGeo, beamMat)
			);
		}
		headlightBeamGroup.visible = Boolean(options.nightLights);
		group.add(headlightBeamGroup);

		// Radial ground contact shadow directly beneath chassis (shared single texture across grid)
		const shadowTex = getSharedContactShadowTexture();
		const shadowGeo = new THREE.PlaneGeometry(2.4, 4.9);
		shadowGeo.rotateX(-Math.PI / 2);
		const shadowMat = new THREE.MeshBasicMaterial({
			color: '#000000',
			map: shadowTex,
			transparent: true,
			opacity: shadowTex ? 1.0 : 0.35,
			depthWrite: false
		});
		geometries.push(shadowGeo);
		materials.push(shadowMat);
		const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
		contactShadow.position.set(0, 0.048, 0.04);
		contactShadow.renderOrder = 4;
		group.add(contactShadow);
	}

	flushMergedBuckets(chassisBuckets, bodyGroup, geometries, shadowEnabled);

	const frontWheelGeo = buildMergedWheelGeometry(0.34, 0.32, 0.39);
	const rearWheelGeo = buildMergedWheelGeometry(0.35, 0.38, 0.39);
	geometries.push(frontWheelGeo, rearWheelGeo);

	const fl = createWheelAssembly(frontWheelGeo, wheelMat, -0.92, 0.34, -1.38, shadowEnabled);
	const fr = createWheelAssembly(frontWheelGeo, wheelMat, 0.92, 0.34, -1.38, shadowEnabled);
	const rl = createWheelAssembly(rearWheelGeo, wheelMat, -0.94, 0.35, 1.38, shadowEnabled);
	const rr = createWheelAssembly(rearWheelGeo, wheelMat, 0.94, 0.35, 1.38, shadowEnabled);
	group.add(fl.steerPivot, fr.steerPivot, rl.steerPivot, rr.steerPivot);

	const updateFromState = (state: VehicleState): void => {
		group.position.set(state.x, state.y, state.z);
		group.rotation.order = 'YXZ';
		group.rotation.set(state.roadSlopePitch ?? 0, state.yaw, 0);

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

		if (!isGhost) {
			brakeLightMat.emissiveIntensity = state.brakeApplied > 0.05 ? 3.2 : 0.25;
		}
	};

	const setNightLights = (enabled: boolean): void => {
		if (isGhost) return;
		headlightMat.emissiveIntensity = enabled ? 2.6 : 0.2;
		if (headlightBeamGroup) {
			headlightBeamGroup.visible = enabled;
		}
	};

	const dispose = (): void => {
		for (const geo of geometries) geo.dispose();
		for (const mat of materials) mat.dispose();
		for (const tex of textures) tex.dispose();
	};

	return { group, updateFromState, setNightLights, dispose };
}
