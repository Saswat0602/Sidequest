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

function buildWallRibbon(
	samples: readonly SplineSample[],
	lateralOffset: number,
	height: number,
	vScale: number,
	faceInward: boolean
): THREE.BufferGeometry {
	const rowCount = samples.length + 1;
	const positions = new Float32Array(rowCount * 2 * 3);
	const uvs = new Float32Array(rowCount * 2 * 2);
	const indices: number[] = [];

	for (let i = 0; i < rowCount; i += 1) {
		const sample = samples[i % samples.length];
		const v = (i / samples.length) * vScale;
		const px = sample.position.x + sample.right.x * lateralOffset;
		const pz = sample.position.z + sample.right.z * lateralOffset;
		const base = i * 6;

		positions[base] = px;
		positions[base + 1] = sample.position.y;
		positions[base + 2] = pz;

		positions[base + 3] = px;
		positions[base + 4] = sample.position.y + height;
		positions[base + 5] = pz;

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
			if (faceInward) {
				indices.push(v0, v1, v2, v1, v3, v2);
			} else {
				indices.push(v0, v2, v1, v1, v2, v3);
			}
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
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

	// Ground plane underneath circuit
	const groundGeo = new THREE.PlaneGeometry(1600, 1600);
	geometries.push(groundGeo);
	const groundMesh = new THREE.Mesh(groundGeo, materials.ground);
	groundMesh.rotation.x = -Math.PI / 2;
	groundMesh.position.y = -0.18;
	groundMesh.receiveShadow = receiveShadows;
	group.add(groundMesh);

	// Left & right runoff aprons
	const leftRunoffGeo = buildPlanarRibbon({
		samples,
		leftOffset: -(barrierW + 4),
		rightOffset: -halfW,
		leftYOffset: -0.04,
		rightYOffset: -0.02,
		vScale: totalLen / 12,
		closed: true
	});
	const rightRunoffGeo = buildPlanarRibbon({
		samples,
		leftOffset: halfW,
		rightOffset: barrierW + 4,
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

	// Embankment skirts blending elevated hills into ground plane
	const leftSkirtGeo = buildEmbankmentSkirt(samples, -barrierW, -(barrierW + 24), -0.22);
	const rightSkirtGeo = buildEmbankmentSkirt(samples, barrierW, barrierW + 24, -0.22);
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

	// Segmented apex/exit kerbs aligned strictly to TrackDefinition.kerbs
	for (const kerb of definition.kerbs) {
		const kerbSamples = sampleKerbPoints(index, kerb);
		const kerbLen = Math.max(4, kerbSamples.length * 2.2);
		const isRumble = kerb.style === 'rumble';
		const innerEdge = kerb.side === 'right' ? halfW : -(halfW + kerb.width);
		const outerEdge = kerb.side === 'right' ? halfW + kerb.width : -halfW;
		const leftY = kerb.side === 'right' ? 0.02 : isRumble ? 0.075 : 0.025;
		const rightY = kerb.side === 'right' ? (isRumble ? 0.075 : 0.025) : 0.02;

		const kerbGeo = buildPlanarRibbon({
			samples: kerbSamples,
			leftOffset: innerEdge,
			rightOffset: outerEdge,
			leftYOffset: leftY,
			rightYOffset: rightY,
			vScale: kerbLen / 2.2,
			closed: false
		});
		geometries.push(kerbGeo);
		const kerbMesh = new THREE.Mesh(kerbGeo, isRumble ? materials.kerbRumble : materials.kerbFlat);
		kerbMesh.receiveShadow = receiveShadows;
		group.add(kerbMesh);
	}

	// Left & right safety barriers
	const leftBarrierGeo = buildWallRibbon(samples, -barrierW, 1.15, totalLen / 4, false);
	const rightBarrierGeo = buildWallRibbon(samples, barrierW, 1.15, totalLen / 4, true);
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
				group.add(new THREE.Mesh(stripGeo, drsFlankMat));
			}

			for (const edgeSample of [zoneSamples[0], zoneSamples[zoneSamples.length - 1]]) {
				const lineMesh = new THREE.Mesh(lineGeo, drsLineMat);
				lineMesh.position.set(
					edgeSample.position.x,
					edgeSample.position.y + 0.036,
					edgeSample.position.z
				);
				lineMesh.rotation.y = Math.atan2(-edgeSample.tangent.x, -edgeSample.tangent.z);
				group.add(lineMesh);
			}
		}
	}

	// Start / Finish gantry with 5 physical red launch lights
	const gantry = buildStartGantryWithLights(samples[0], halfW, materials.gantry, materials.checker);
	group.add(gantry.group);

	// Biome scenery
	const scenery = buildTrackScenery(samples, definition);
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
