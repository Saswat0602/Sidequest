import * as THREE from 'three';
import { buildStartGantryWithLights } from '#lib/games/kerb-racing/renderer/gantry.js';
import { createTrackMaterialSet } from '#lib/games/kerb-racing/renderer/materials.js';
import { buildTrackScenery } from '#lib/games/kerb-racing/renderer/scenery.js';
import { createEmptySplineSample, type SplineSample } from '#lib/games/kerb-racing/track/spline.js';
import type { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';
import type { KerbSegment, TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

export interface TrackMeshHandle {
	readonly group: THREE.Group;
	setGantryLights: (count: number) => void;
	dispose: () => void;
}

export interface TrackMeshOptions {
	readonly anisotropy?: number;
	readonly receiveShadows?: boolean;
}

interface RibbonConfig {
	samples: readonly SplineSample[];
	leftOffset: number;
	rightOffset: number;
	leftYOffset: number;
	rightYOffset: number;
	vScale: number;
	closed: boolean;
}

function buildPlanarRibbon(config: RibbonConfig): THREE.BufferGeometry {
	const { samples, leftOffset, rightOffset, leftYOffset, rightYOffset, vScale, closed } = config;
	const rowCount = closed ? samples.length + 1 : samples.length;
	const positions = new Float32Array(rowCount * 2 * 3);
	const uvs = new Float32Array(rowCount * 2 * 2);
	const indices: number[] = [];

	for (let i = 0; i < rowCount; i += 1) {
		const sample = samples[i % samples.length];
		const v = (i / samples.length) * vScale;
		const base = i * 6;

		positions[base] = sample.position.x + sample.right.x * leftOffset;
		positions[base + 1] = sample.position.y + leftYOffset;
		positions[base + 2] = sample.position.z + sample.right.z * leftOffset;

		positions[base + 3] = sample.position.x + sample.right.x * rightOffset;
		positions[base + 4] = sample.position.y + rightYOffset;
		positions[base + 5] = sample.position.z + sample.right.z * rightOffset;

		const uvBase = i * 4;
		uvs[uvBase] = 0;
		uvs[uvBase + 1] = v;
		uvs[uvBase + 2] = 1;
		uvs[uvBase + 3] = v;

		if (i < rowCount - 1) {
			const v0 = i * 2;
			const v1 = v0 + 1;
			const v2 = v0 + 2;
			const v3 = v0 + 3;
			indices.push(v0, v1, v2, v1, v3, v2);
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

function buildEmbankmentSkirt(
	samples: readonly SplineSample[],
	roadOffset: number,
	groundOffset: number,
	groundY: number
): THREE.BufferGeometry {
	const rowCount = samples.length + 1;
	const positions = new Float32Array(rowCount * 2 * 3);
	const indices: number[] = [];
	const roadIsLeft = roadOffset < groundOffset;

	for (let i = 0; i < rowCount; i += 1) {
		const sample = samples[i % samples.length];
		const base = i * 6;

		const leftOff = roadIsLeft ? roadOffset : groundOffset;
		const rightOff = roadIsLeft ? groundOffset : roadOffset;
		const leftY = roadIsLeft ? sample.position.y - 0.04 : groundY;
		const rightY = roadIsLeft ? groundY : sample.position.y - 0.04;

		positions[base] = sample.position.x + sample.right.x * leftOff;
		positions[base + 1] = leftY;
		positions[base + 2] = sample.position.z + sample.right.z * leftOff;

		positions[base + 3] = sample.position.x + sample.right.x * rightOff;
		positions[base + 4] = rightY;
		positions[base + 5] = sample.position.z + sample.right.z * rightOff;

		if (i < rowCount - 1) {
			const v0 = i * 2;
			const v1 = v0 + 1;
			const v2 = v0 + 2;
			const v3 = v0 + 3;
			indices.push(v0, v1, v2, v1, v3, v2);
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

const BARRIER_THICKNESS = 0.45;
const BARRIER_HEIGHT = 1.15;
const BARRIER_EMBED_DEPTH = 0.14;

function buildSolidBarrier(
	samples: readonly SplineSample[],
	innerEdge: number,
	outerEdge: number,
	vScale: number
): THREE.BufferGeometry {
	const leftOff = Math.min(innerEdge, outerEdge);
	const rightOff = Math.max(innerEdge, outerEdge);
	const rowCount = samples.length + 1;
	// 4 corners per cross-section: [leftBase, leftTop, rightTop, rightBase]
	const positions = new Float32Array(rowCount * 4 * 3);
	const uvs = new Float32Array(rowCount * 4 * 2);
	const indices: number[] = [];

	for (let i = 0; i < rowCount; i += 1) {
		const sample = samples[i % samples.length];
		const v = (i / samples.length) * vScale;
		const lx = sample.position.x + sample.right.x * leftOff;
		const lz = sample.position.z + sample.right.z * leftOff;
		const rx = sample.position.x + sample.right.x * rightOff;
		const rz = sample.position.z + sample.right.z * rightOff;
		const baseY = sample.position.y - BARRIER_EMBED_DEPTH;
		const topY = sample.position.y + BARRIER_HEIGHT;

		const pBase = i * 12;
		positions[pBase] = lx;
		positions[pBase + 1] = baseY;
		positions[pBase + 2] = lz;
		positions[pBase + 3] = lx;
		positions[pBase + 4] = topY;
		positions[pBase + 5] = lz;
		positions[pBase + 6] = rx;
		positions[pBase + 7] = topY;
		positions[pBase + 8] = rz;
		positions[pBase + 9] = rx;
		positions[pBase + 10] = baseY;
		positions[pBase + 11] = rz;

		const uvBase = i * 8;
		uvs[uvBase] = 0;
		uvs[uvBase + 1] = v;
		uvs[uvBase + 2] = 0.4;
		uvs[uvBase + 3] = v;
		uvs[uvBase + 4] = 0.6;
		uvs[uvBase + 5] = v;
		uvs[uvBase + 6] = 1;
		uvs[uvBase + 7] = v;

		if (i < rowCount - 1) {
			const a = i * 4;
			const b = a + 4;
			// Left face (-X), top cap (+Y), right face (+X)
			indices.push(a, b, a + 1, a + 1, b, b + 1);
			indices.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
			indices.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

function buildSolidKerbGeometry(
	samples: readonly SplineSample[],
	side: 'left' | 'right',
	roadHalfWidth: number,
	width: number,
	isRumble: boolean,
	vScale: number
): THREE.BufferGeometry {
	const innerOff = side === 'right' ? roadHalfWidth : -roadHalfWidth;
	const outerOff = side === 'right' ? roadHalfWidth + width : -(roadHalfWidth + width);
	const leftOff = Math.min(innerOff, outerOff);
	const rightOff = Math.max(innerOff, outerOff);
	const innerY = 0.02;
	const outerY = isRumble ? 0.095 : 0.028;
	const skirtBottomY = -0.06;
	const leftY = side === 'right' ? innerY : outerY;
	const rightY = side === 'right' ? outerY : innerY;

	const positions: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	const pushVert = (x: number, y: number, z: number, u: number, v: number): number => {
		const idx = positions.length / 3;
		positions.push(x, y, z);
		uvs.push(u, v);
		return idx;
	};

	const topStart = 0;
	for (let i = 0; i < samples.length; i += 1) {
		const s = samples[i];
		const v = (i / Math.max(1, samples.length - 1)) * vScale;
		pushVert(
			s.position.x + s.right.x * leftOff,
			s.position.y + leftY,
			s.position.z + s.right.z * leftOff,
			0,
			v
		);
		pushVert(
			s.position.x + s.right.x * rightOff,
			s.position.y + rightY,
			s.position.z + s.right.z * rightOff,
			1,
			v
		);
		if (i < samples.length - 1) {
			const v0 = topStart + i * 2;
			indices.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
		}
	}

	// Outer vertical skirt closing the elevated kerb edge down into the runoff apron
	const skirtStart = positions.length / 3;
	for (let i = 0; i < samples.length; i += 1) {
		const s = samples[i];
		const v = (i / Math.max(1, samples.length - 1)) * vScale;
		const ox = s.position.x + s.right.x * outerOff;
		const oz = s.position.z + s.right.z * outerOff;
		pushVert(ox, s.position.y + outerY, oz, 1, v);
		pushVert(ox, s.position.y + skirtBottomY, oz, 1, v);
		if (i < samples.length - 1) {
			const a = skirtStart + i * 2;
			if (side === 'right') {
				indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
			} else {
				indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
	}

	// Start & end wedge caps closing both ends of the kerb strip
	for (const endIdx of [0, samples.length - 1]) {
		const s = samples[endIdx];
		const pInBot = pushVert(
			s.position.x + s.right.x * innerOff,
			s.position.y + skirtBottomY,
			s.position.z + s.right.z * innerOff,
			0,
			0
		);
		const pOutBot = pushVert(
			s.position.x + s.right.x * outerOff,
			s.position.y + skirtBottomY,
			s.position.z + s.right.z * outerOff,
			1,
			0
		);
		const pOutTop = pushVert(
			s.position.x + s.right.x * outerOff,
			s.position.y + outerY,
			s.position.z + s.right.z * outerOff,
			1,
			1
		);
		const pInTop = pushVert(
			s.position.x + s.right.x * innerOff,
			s.position.y + innerY,
			s.position.z + s.right.z * innerOff,
			0,
			1
		);
		const flip = (endIdx === 0) === (side === 'right');
		if (flip) indices.push(pInBot, pOutBot, pOutTop, pInBot, pOutTop, pInTop);
		else indices.push(pInBot, pOutTop, pOutBot, pInBot, pInTop, pOutTop);
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

function sampleKerbPoints(index: TrackSpatialIndex, kerb: KerbSegment): SplineSample[] {
	const span = kerb.startS <= kerb.endS ? kerb.endS - kerb.startS : 1 - kerb.startS + kerb.endS;
	const arcLen = Math.max(4, span * index.totalLength);
	const steps = Math.max(8, Math.ceil(arcLen / 2.2));
	const result: SplineSample[] = [];
	for (let i = 0; i <= steps; i += 1) {
		const s = (kerb.startS + (i / steps) * span) % 1;
		result.push(index.spline.sampleAt(s));
	}
	return result;
}

/**
 * Generates procedural Three.js road, kerb, runoff, barrier, and gantry meshes
 * for a TrackDefinition and returns a handle with explicit GPU disposal.
 */
export function buildTrackMeshes(
	index: TrackSpatialIndex,
	definition: TrackDefinition,
	options: TrackMeshOptions = {}
): TrackMeshHandle {
	const receiveShadows = options.receiveShadows ?? true;
	const group = new THREE.Group();
	group.name = `track-${definition.id}`;

	const materials = createTrackMaterialSet(definition.palette, {
		anisotropy: options.anisotropy
	});
	const geometries: THREE.BufferGeometry[] = [];
	const drsMaterials: THREE.Material[] = [];

	const ringSegments = 360;
	const samples: SplineSample[] = [];
	const temp = createEmptySplineSample();
	for (let i = 0; i < ringSegments; i += 1) {
		index.spline.sampleInto(i / ringSegments, temp);
		samples.push({
			s: temp.s,
			position: { ...temp.position },
			tangent: { ...temp.tangent },
			right: { ...temp.right },
			up: { ...temp.up },
			curvature: temp.curvature
		});
	}

	const halfW = definition.roadHalfWidth;
	const barrierW = halfW + definition.runoffWidth;
	const totalLen = index.totalLength;
	let minSplineY = Infinity;
	for (let i = 0; i < samples.length; i += 1) {
		if (samples[i].position.y < minSplineY) minSplineY = samples[i].position.y;
	}
	const groundY = Math.min(-0.35, minSplineY - 0.35);

	// Ground plane positioned strictly below minimum track/runoff elevation
	const groundGeo = new THREE.PlaneGeometry(1600, 1600);
	geometries.push(groundGeo);
	const groundMesh = new THREE.Mesh(groundGeo, materials.ground);
	groundMesh.rotation.x = -Math.PI / 2;
	groundMesh.position.y = groundY;
	groundMesh.receiveShadow = receiveShadows;
	group.add(groundMesh);

	// Left & right runoff aprons terminating flush inside barrier thickness (no embankment overlap)
	const leftRunoffGeo = buildPlanarRibbon({
		samples,
		leftOffset: -(barrierW + BARRIER_THICKNESS),
		rightOffset: -halfW,
		leftYOffset: -0.04,
		rightYOffset: -0.02,
		vScale: totalLen / 12,
		closed: true
	});
	const rightRunoffGeo = buildPlanarRibbon({
		samples,
		leftOffset: halfW,
		rightOffset: barrierW + BARRIER_THICKNESS,
		leftYOffset: -0.02,
		rightYOffset: -0.04,
		vScale: totalLen / 12,
		closed: true
	});
	geometries.push(leftRunoffGeo, rightRunoffGeo);

	const leftRunoff = new THREE.Mesh(leftRunoffGeo, materials.runoff);
	const rightRunoff = new THREE.Mesh(rightRunoffGeo, materials.runoff);
	leftRunoff.receiveShadow = receiveShadows;
	rightRunoff.receiveShadow = receiveShadows;
	group.add(leftRunoff, rightRunoff);

	// Embankment skirts starting cleanly outside the solid barrier walls down to groundY
	const leftSkirtGeo = buildEmbankmentSkirt(
		samples,
		-(barrierW + BARRIER_THICKNESS),
		-(barrierW + 24),
		groundY - 0.04
	);
	const rightSkirtGeo = buildEmbankmentSkirt(
		samples,
		barrierW + BARRIER_THICKNESS,
		barrierW + 24,
		groundY - 0.04
	);
	geometries.push(leftSkirtGeo, rightSkirtGeo);
	const leftSkirt = new THREE.Mesh(leftSkirtGeo, materials.ground);
	const rightSkirt = new THREE.Mesh(rightSkirtGeo, materials.ground);
	leftSkirt.receiveShadow = receiveShadows;
	rightSkirt.receiveShadow = receiveShadows;
	group.add(leftSkirt, rightSkirt);

	// Main asphalt ribbon
	const roadGeo = buildPlanarRibbon({
		samples,
		leftOffset: -halfW,
		rightOffset: halfW,
		leftYOffset: 0.01,
		rightYOffset: 0.01,
		vScale: totalLen / 14,
		closed: true
	});
	geometries.push(roadGeo);
	const roadMesh = new THREE.Mesh(roadGeo, materials.asphalt);
	roadMesh.receiveShadow = receiveShadows;
	group.add(roadMesh);

	// Segmented solid apex/exit kerbs with outer skirts and end caps
	for (const kerb of definition.kerbs) {
		const kerbSamples = sampleKerbPoints(index, kerb);
		const kerbLen = Math.max(4, kerbSamples.length * 2.2);
		const isRumble = kerb.style === 'rumble';
		const kerbGeo = buildSolidKerbGeometry(
			kerbSamples,
			kerb.side,
			halfW,
			kerb.width,
			isRumble,
			kerbLen / 2.2
		);
		geometries.push(kerbGeo);
		const kerbMesh = new THREE.Mesh(kerbGeo, isRumble ? materials.kerbRumble : materials.kerbFlat);
		kerbMesh.receiveShadow = receiveShadows;
		group.add(kerbMesh);
	}

	// Solid thick left & right safety barriers embedded below runoff apron
	const leftBarrierGeo = buildSolidBarrier(
		samples,
		-barrierW,
		-(barrierW + BARRIER_THICKNESS),
		totalLen / 4
	);
	const rightBarrierGeo = buildSolidBarrier(
		samples,
		barrierW,
		barrierW + BARRIER_THICKNESS,
		totalLen / 4
	);
	geometries.push(leftBarrierGeo, rightBarrierGeo);
	const leftBarrier = new THREE.Mesh(leftBarrierGeo, materials.barrier);
	const rightBarrier = new THREE.Mesh(rightBarrierGeo, materials.barrier);
	leftBarrier.castShadow = receiveShadows;
	rightBarrier.castShadow = receiveShadows;
	group.add(leftBarrier, rightBarrier);

	// DRS zone painted tarmac flank strips and activation/end lines
	if (definition.drsZones && definition.drsZones.length > 0) {
		const drsFlankMat = new THREE.MeshBasicMaterial({
			color: definition.lighting.night ? '#34d399' : '#1f6e4a',
			transparent: true,
			opacity: definition.lighting.night ? 0.65 : 0.78,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1
		});
		const drsLineMat = new THREE.MeshBasicMaterial({
			color: '#f4f4f1',
			polygonOffset: true,
			polygonOffsetFactor: -2,
			polygonOffsetUnits: -2
		});
		drsMaterials.push(drsFlankMat, drsLineMat);

		const lineGeo = new THREE.PlaneGeometry(halfW * 2 - 0.8, 0.36);
		lineGeo.rotateX(-Math.PI / 2);
		geometries.push(lineGeo);

		for (const zone of definition.drsZones) {
			const span = zone.startS <= zone.endS ? zone.endS - zone.startS : 1 - zone.startS + zone.endS;
			const steps = Math.max(8, Math.ceil((span * totalLen) / 6));
			const zoneSamples: SplineSample[] = [];
			for (let i = 0; i <= steps; i += 1) {
				zoneSamples.push(index.spline.sampleAt((zone.startS + (i / steps) * span) % 1));
			}

			for (const side of [-1, 1]) {
				const offsetCenter = side * (halfW - 0.75);
				const stripGeo = buildPlanarRibbon({
					samples: zoneSamples,
					leftOffset: offsetCenter - 0.14,
					rightOffset: offsetCenter + 0.14,
					leftYOffset: 0.032,
					rightYOffset: 0.032,
					vScale: 1,
					closed: false
				});
				geometries.push(stripGeo);
				const stripMesh = new THREE.Mesh(stripGeo, drsFlankMat);
				stripMesh.renderOrder = 2;
				group.add(stripMesh);
			}

			for (const edgeSample of [zoneSamples[0], zoneSamples[zoneSamples.length - 1]]) {
				const lineMesh = new THREE.Mesh(lineGeo, drsLineMat);
				const slopePitch = Math.asin(Math.max(-0.5, Math.min(0.5, edgeSample.tangent.y)));
				lineMesh.position.set(
					edgeSample.position.x,
					edgeSample.position.y + 0.036,
					edgeSample.position.z
				);
				lineMesh.rotation.order = 'YXZ';
				lineMesh.rotation.set(
					slopePitch,
					Math.atan2(-edgeSample.tangent.x, -edgeSample.tangent.z),
					0
				);
				lineMesh.renderOrder = 2;
				group.add(lineMesh);
			}
		}
	}

	// Start / Finish gantry with 5 physical red launch lights seated outside barriers
	const gantry = buildStartGantryWithLights(
		samples[0],
		halfW,
		materials.gantry,
		materials.checker,
		barrierW
	);
	group.add(gantry.group);

	// Biome scenery
	const scenery = buildTrackScenery(samples, definition, { groundY, totalLength: totalLen });
	group.add(scenery.group);

	return {
		group,
		setGantryLights: (count: number) => gantry.setLightsLit(count),
		dispose: () => {
			gantry.dispose();
			scenery.dispose();
			for (const geo of geometries) geo.dispose();
			for (const mat of drsMaterials) mat.dispose();
			materials.dispose();
		}
	};
}
