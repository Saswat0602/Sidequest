import * as THREE from 'three';
import type { SplineSample } from '#lib/games/kerb-racing/track/spline.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

export interface SceneryHandle {
	readonly group: THREE.Group;
	dispose: () => void;
}

export interface SceneryOptions {
	readonly groundY?: number;
	readonly totalLength?: number;
}

interface SceneryBuilderContext {
	samples: readonly SplineSample[];
	barrierW: number;
	roadHalfW: number;
	groundY: number;
	totalLength: number;
	definition: TrackDefinition;
	group: THREE.Group;
	geometries: THREE.BufferGeometry[];
	materials: THREE.Material[];
	instancedMeshes: THREE.InstancedMesh[];
}

function estimateTotalLength(samples: readonly SplineSample[]): number {
	let len = 0;
	for (let i = 0; i < samples.length; i += 1) {
		const a = samples[i];
		const b = samples[(i + 1) % samples.length];
		len += Math.hypot(
			b.position.x - a.position.x,
			b.position.y - a.position.y,
			b.position.z - a.position.z
		);
	}
	return Math.max(1, len);
}

function getKerbWidthAt(definition: TrackDefinition, s: number, side: 'left' | 'right'): number {
	let width = 0;
	for (const kerb of definition.kerbs) {
		if (kerb.side !== side) continue;
		const inside =
			kerb.startS <= kerb.endS
				? s >= kerb.startS && s <= kerb.endS
				: s >= kerb.startS || s <= kerb.endS;
		if (inside && kerb.width > width) width = kerb.width;
	}
	return width;
}

function sampleTerrainY(
	ctx: SceneryBuilderContext,
	splineY: number,
	distFromCenter: number
): number {
	const embankmentStart = ctx.barrierW;
	const embankmentEnd = ctx.barrierW + 24;
	if (distFromCenter >= embankmentEnd) return ctx.groundY;
	if (distFromCenter <= embankmentStart) return splineY;
	const t = (distFromCenter - embankmentStart) / 24;
	return splineY + (ctx.groundY - splineY) * t;
}

function isClearOfTrack(
	samples: readonly SplineSample[],
	x: number,
	z: number,
	minDist: number
): boolean {
	const minDistSq = minDist * minDist;
	for (let i = 0; i < samples.length; i += 4) {
		const dx = x - samples[i].position.x;
		const dz = z - samples[i].position.z;
		if (dx * dx + dz * dz < minDistSq) return false;
	}
	return true;
}

function addCornerChevrons(ctx: SceneryBuilderContext, dummy: THREE.Object3D): void {
	const transforms: THREE.Matrix4[] = [];
	const faceTransforms: THREE.Matrix4[] = [];
	const postTransforms: THREE.Matrix4[] = [];

	for (let i = 0; i < ctx.samples.length; i += 5) {
		const s = ctx.samples[i];
		if (Math.abs(s.curvature) <= 0.017) continue;
		const outside = s.curvature > 0 ? -1 : 1;
		const dist = ctx.barrierW + 1.25;
		const yaw = Math.atan2(-s.tangent.x, -s.tangent.z) + outside * 0.36;
		const bx = s.position.x + s.right.x * dist * outside;
		const by = s.position.y + 1.85;
		const bz = s.position.z + s.right.z * dist * outside;

		dummy.position.set(bx, by, bz);
		dummy.rotation.set(0, yaw, 0);
		dummy.scale.set(1, 1, 1);
		dummy.updateMatrix();
		transforms.push(dummy.matrix.clone());

		// Reflective inner chevron stripe facing approaching drivers at both day and night
		dummy.position.set(bx - s.tangent.x * 0.12, by, bz - s.tangent.z * 0.12);
		dummy.scale.set(0.76, 0.56, 0.12);
		dummy.updateMatrix();
		faceTransforms.push(dummy.matrix.clone());

		// Twin steel support posts anchored into ground/embankment
		const postRightX = Math.cos(yaw);
		const postRightZ = -Math.sin(yaw);
		for (const side of [-0.72, 0.72]) {
			dummy.position.set(bx + postRightX * side, s.position.y + 0.58, bz + postRightZ * side);
			dummy.rotation.set(0, yaw, 0);
			dummy.scale.set(1, 1, 1);
			dummy.updateMatrix();
			postTransforms.push(dummy.matrix.clone());
		}
	}

	if (transforms.length === 0) return;
	const backGeo = new THREE.BoxGeometry(2.15, 1.15, 0.18);
	const backMat = new THREE.MeshBasicMaterial({
		color: ctx.definition.lighting.night ? '#1a1a18' : ctx.definition.palette.barrierPrimary
	});
	const stripeGeo = new THREE.BoxGeometry(1.5, 0.42, 0.12);
	const stripeMat = new THREE.MeshBasicMaterial({
		color: ctx.definition.lighting.night ? '#f4f4f1' : '#ffffff'
	});
	const postGeo = new THREE.BoxGeometry(0.12, 1.56, 0.12);
	const postMat = new THREE.MeshLambertMaterial({ color: '#3f3f46' });
	ctx.geometries.push(backGeo, stripeGeo, postGeo);
	ctx.materials.push(backMat, stripeMat, postMat);

	const backs = new THREE.InstancedMesh(backGeo, backMat, transforms.length);
	const stripes = new THREE.InstancedMesh(stripeGeo, stripeMat, faceTransforms.length);
	const posts = new THREE.InstancedMesh(postGeo, postMat, postTransforms.length);
	for (let i = 0; i < transforms.length; i += 1) {
		backs.setMatrixAt(i, transforms[i]);
		stripes.setMatrixAt(i, faceTransforms[i]);
	}
	for (let i = 0; i < postTransforms.length; i += 1) {
		posts.setMatrixAt(i, postTransforms[i]);
	}
	ctx.instancedMeshes.push(backs, stripes, posts);
	ctx.group.add(backs, stripes, posts);
}

function addBrakingBoards(ctx: SceneryBuilderContext, dummy: THREE.Object3D): void {
	const boardTransforms: THREE.Matrix4[] = [];
	const barTransforms: THREE.Matrix4[] = [];
	const barColors: THREE.Color[] = [];
	const postTransforms: THREE.Matrix4[] = [];
	const sampleCount = ctx.samples.length;
	const metersPerSample = ctx.totalLength / Math.max(1, sampleCount);
	const isNight = ctx.definition.lighting.night;
	const color150 = new THREE.Color(isNight ? '#f4f4f1' : '#141413');
	const color100 = new THREE.Color('#d97706');
	const color50 = new THREE.Color('#b92b27');

	let cooldown = 0;
	for (let i = 0; i < sampleCount; i += 1) {
		if (cooldown > 0) {
			cooldown -= 1;
			continue;
		}
		const prev = ctx.samples[(i - 1 + sampleCount) % sampleCount];
		const curr = ctx.samples[i];
		const next = ctx.samples[(i + 1) % sampleCount];
		const absK = Math.abs(curr.curvature);
		if (absK < 0.024 || absK < Math.abs(prev.curvature) || absK < Math.abs(next.curvature)) {
			continue;
		}
		cooldown = Math.max(12, Math.round(70 / metersPerSample));

		// Place 150m / 100m / 50m markers using real track arc distance leading into the braking apex
		const outside = curr.curvature > 0 ? -1 : 1;
		const dist = ctx.barrierW + 1.55;
		const offsets = [
			{ meters: 150, bars: 3, col: color150 },
			{ meters: 100, bars: 2, col: color100 },
			{ meters: 50, bars: 1, col: color50 }
		];

		for (const marker of offsets) {
			const stepBack = Math.max(1, Math.round(marker.meters / metersPerSample));
			const idx = (i - stepBack + sampleCount) % sampleCount;
			const s = ctx.samples[idx];
			if (marker.meters >= 100 && Math.abs(s.curvature) > 0.022) continue;
			const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
			const bx = s.position.x + s.right.x * dist * outside;
			const by = s.position.y + 1.45;
			const bz = s.position.z + s.right.z * dist * outside;
			if (!isClearOfTrack(ctx.samples, bx, bz, ctx.barrierW + 0.8)) continue;

			dummy.position.set(bx, by, bz);
			dummy.rotation.set(0, yaw, 0);
			dummy.scale.set(1, 1, 1);
			dummy.updateMatrix();
			boardTransforms.push(dummy.matrix.clone());

			for (let b = 0; b < marker.bars; b += 1) {
				const lateral = (b - (marker.bars - 1) * 0.5) * 0.42;
				dummy.position.set(
					bx + s.right.x * lateral - s.tangent.x * 0.14,
					by,
					bz + s.right.z * lateral - s.tangent.z * 0.14
				);
				dummy.rotation.set(0, yaw, 0);
				dummy.scale.set(0.24, 0.92, 0.08);
				dummy.updateMatrix();
				barTransforms.push(dummy.matrix.clone());
				barColors.push(marker.col);
			}

			for (const side of [-0.55, 0.55]) {
				dummy.position.set(bx + s.right.x * side, s.position.y + 0.34, bz + s.right.z * side);
				dummy.rotation.set(0, yaw, 0);
				dummy.scale.set(1, 1, 1);
				dummy.updateMatrix();
				postTransforms.push(dummy.matrix.clone());
			}
		}
	}

	if (boardTransforms.length === 0) return;
	const boardGeo = new THREE.BoxGeometry(1.65, 1.45, 0.16);
	const boardMat = new THREE.MeshBasicMaterial({ color: isNight ? '#242421' : '#f4f4f1' });
	const barGeo = new THREE.BoxGeometry(1, 1, 1);
	const barMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
	const postGeo = new THREE.BoxGeometry(0.12, 1.08, 0.12);
	const postMat = new THREE.MeshLambertMaterial({ color: '#3f3f46' });
	ctx.geometries.push(boardGeo, barGeo, postGeo);
	ctx.materials.push(boardMat, barMat, postMat);

	const boards = new THREE.InstancedMesh(boardGeo, boardMat, boardTransforms.length);
	for (let i = 0; i < boardTransforms.length; i += 1) {
		boards.setMatrixAt(i, boardTransforms[i]);
	}
	const bars = new THREE.InstancedMesh(barGeo, barMat, barTransforms.length);
	for (let i = 0; i < barTransforms.length; i += 1) {
		bars.setMatrixAt(i, barTransforms[i]);
		bars.setColorAt(i, barColors[i]);
	}
	const posts = new THREE.InstancedMesh(postGeo, postMat, postTransforms.length);
	for (let i = 0; i < postTransforms.length; i += 1) {
		posts.setMatrixAt(i, postTransforms[i]);
	}
	ctx.instancedMeshes.push(boards, bars, posts);
	ctx.group.add(boards, bars, posts);
}

function addApexBollards(ctx: SceneryBuilderContext, dummy: THREE.Object3D): void {
	const transforms: THREE.Matrix4[] = [];
	for (let i = 0; i < ctx.samples.length; i += 7) {
		const s = ctx.samples[i];
		if (Math.abs(s.curvature) < 0.024) continue;
		const inside = s.curvature > 0 ? 1 : -1;
		const side = inside > 0 ? 'right' : 'left';
		const kerbW = getKerbWidthAt(ctx.definition, s.s, side);
		// Place cleanly outside driveable kerbs while staying inside outer safety barriers
		const dist = Math.min(ctx.barrierW - 0.55, ctx.roadHalfW + Math.max(kerbW, 1.8) + 0.55);
		dummy.position.set(
			s.position.x + s.right.x * dist * inside,
			s.position.y + 0.36,
			s.position.z + s.right.z * dist * inside
		);
		dummy.rotation.set(0, 0, 0);
		dummy.scale.set(1, 1, 1);
		dummy.updateMatrix();
		transforms.push(dummy.matrix.clone());
	}
	if (transforms.length === 0) return;

	const bollardGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.76, 6);
	const bollardMat = new THREE.MeshBasicMaterial({
		color: ctx.definition.lighting.night ? '#b92b27' : '#d97706'
	});
	ctx.geometries.push(bollardGeo);
	ctx.materials.push(bollardMat);

	const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, transforms.length);
	for (let i = 0; i < transforms.length; i += 1) {
		bollards.setMatrixAt(i, transforms[i]);
	}
	ctx.instancedMeshes.push(bollards);
	ctx.group.add(bollards);
}

function addGrandstand(ctx: SceneryBuilderContext): void {
	const sf = ctx.samples[0];
	const dist = ctx.barrierW + 10;
	const cx = sf.position.x + sf.right.x * dist;
	const cz = sf.position.z + sf.right.z * dist;
	const checkOffsets = [-18, 0, 18];
	for (const off of checkOffsets) {
		const px = cx + sf.tangent.x * off;
		const pz = cz + sf.tangent.z * off;
		if (!isClearOfTrack(ctx.samples, px, pz, ctx.barrierW + 4.5)) {
			return;
		}
	}

	const yaw = Math.atan2(-sf.tangent.x, -sf.tangent.z);
	const stand = new THREE.Group();
	stand.position.set(cx, sf.position.y, cz);
	stand.rotation.y = yaw;

	const baseGeo = new THREE.BoxGeometry(7.5, 4.8, 38);
	const roofGeo = new THREE.BoxGeometry(10.5, 0.5, 40);
	const baseMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
	const roofMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
	ctx.geometries.push(baseGeo, roofGeo);
	ctx.materials.push(baseMat, roofMat);

	const base = new THREE.Mesh(baseGeo, baseMat);
	base.position.y = 2.4;
	const roof = new THREE.Mesh(roofGeo, roofMat);
	roof.position.set(-1.0, 6.8, 0);
	stand.add(base, roof);
	ctx.group.add(stand);
}

function addTreeBiome(
	ctx: SceneryBuilderContext,
	dummy: THREE.Object3D,
	foliageHex: string,
	isPalm: boolean
): void {
	const spots: Array<{ x: number; y: number; z: number; scale: number; lean: number }> = [];
	for (let i = 0; i < ctx.samples.length; i += 4) {
		const s = ctx.samples[i];
		for (const side of [-1, 1]) {
			const dist = ctx.barrierW + 12 + ((i * 19 + (side > 0 ? 11 : 0)) % 36);
			const x = s.position.x + s.right.x * dist * side;
			const z = s.position.z + s.right.z * dist * side;
			if (!isClearOfTrack(ctx.samples, x, z, ctx.barrierW + 6)) continue;
			const terrainY = sampleTerrainY(ctx, s.position.y, dist);
			spots.push({
				x,
				y: terrainY - 0.2,
				z,
				scale: 0.8 + ((i * 7 + (side > 0 ? 3 : 0)) % 7) * 0.08,
				lean: isPalm ? side * 0.14 : 0
			});
		}
	}
	if (spots.length === 0) return;

	const trunkGeo = isPalm
		? new THREE.CylinderGeometry(0.28, 0.5, 9.5, 6)
		: new THREE.CylinderGeometry(0.28, 0.42, 2.5, 5);
	const crownGeo = isPalm
		? new THREE.ConeGeometry(3.6, 2.2, 7)
		: new THREE.ConeGeometry(2.3, 7.2, 6);
	const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b4c35' });
	const crownMat = new THREE.MeshLambertMaterial({ color: foliageHex });
	ctx.geometries.push(trunkGeo, crownGeo);
	ctx.materials.push(trunkMat, crownMat);

	const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
	const crowns = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
	ctx.instancedMeshes.push(trunks, crowns);

	for (let i = 0; i < spots.length; i += 1) {
		const spot = spots[i];
		const trunkY = isPalm ? 4.4 * spot.scale : 1.0 * spot.scale;
		const crownY = isPalm ? 9.0 * spot.scale : 4.7 * spot.scale;

		dummy.position.set(spot.x, spot.y + trunkY, spot.z);
		dummy.rotation.set(0, i * 0.7, spot.lean);
		dummy.scale.setScalar(spot.scale);
		dummy.updateMatrix();
		trunks.setMatrixAt(i, dummy.matrix);

		dummy.position.set(spot.x, spot.y + crownY, spot.z);
		dummy.rotation.set(0, i * 1.1, 0);
		dummy.scale.setScalar(spot.scale);
		dummy.updateMatrix();
		crowns.setMatrixAt(i, dummy.matrix);
	}
	ctx.group.add(trunks, crowns);
}

function addMidnightScenery(ctx: SceneryBuilderContext, dummy: THREE.Object3D): void {
	const archIndices: number[] = [];
	for (let i = 18; i < ctx.samples.length; i += 28) {
		archIndices.push(i);
	}

	const barGeo = new THREE.BoxGeometry(1, 1, 1);
	const archMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
	const towerMat = new THREE.MeshLambertMaterial({ color: '#1a1a18' });
	const crownMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
	ctx.geometries.push(barGeo);
	ctx.materials.push(archMat, towerMat, crownMat);

	const floodIvory = new THREE.Color('#f4f4f1');
	const accentCrimson = new THREE.Color('#b92b27');

	if (archIndices.length > 0) {
		const postSpan = ctx.barrierW + 0.65;
		const arches = new THREE.InstancedMesh(barGeo, archMat, archIndices.length * 3);
		let idx = 0;
		for (let k = 0; k < archIndices.length; k += 1) {
			const s = ctx.samples[archIndices[k]];
			const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
			const col = k % 2 === 0 ? floodIvory : accentCrimson;

			dummy.rotation.set(0, yaw, 0);
			dummy.position.set(
				s.position.x - s.right.x * postSpan,
				s.position.y + 3.6,
				s.position.z - s.right.z * postSpan
			);
			dummy.scale.set(0.36, 7.8, 0.36);
			dummy.updateMatrix();
			arches.setMatrixAt(idx, dummy.matrix);
			arches.setColorAt(idx, col);
			idx += 1;

			dummy.position.set(
				s.position.x + s.right.x * postSpan,
				s.position.y + 3.6,
				s.position.z + s.right.z * postSpan
			);
			dummy.updateMatrix();
			arches.setMatrixAt(idx, dummy.matrix);
			arches.setColorAt(idx, col);
			idx += 1;

			dummy.position.set(s.position.x, s.position.y + 7.5, s.position.z);
			dummy.scale.set(postSpan * 2 + 0.4, 0.4, 0.4);
			dummy.updateMatrix();
			arches.setMatrixAt(idx, dummy.matrix);
			arches.setColorAt(idx, col);
			idx += 1;
		}
		ctx.instancedMeshes.push(arches);
		ctx.group.add(arches);
	}

	const towers: Array<{ x: number; z: number; w: number; h: number; d: number; col: THREE.Color }> =
		[];
	for (let i = 0; i < ctx.samples.length; i += 5) {
		const s = ctx.samples[i];
		for (const side of [-1, 1]) {
			const dist = ctx.barrierW + 14 + ((i * 23 + (side > 0 ? 7 : 0)) % 30);
			const x = s.position.x + s.right.x * dist * side;
			const z = s.position.z + s.right.z * dist * side;
			if (!isClearOfTrack(ctx.samples, x, z, ctx.barrierW + 8)) continue;
			towers.push({
				x,
				z,
				w: 9 + ((i * 7) % 8),
				h: 20 + ((i * 19 + (side > 0 ? 11 : 0)) % 40),
				d: 9 + ((i * 11) % 8),
				col: (i + (side > 0 ? 1 : 0)) % 2 === 0 ? floodIvory : accentCrimson
			});
		}
	}

	if (towers.length > 0) {
		const towerInst = new THREE.InstancedMesh(barGeo, towerMat, towers.length);
		const crownInst = new THREE.InstancedMesh(barGeo, crownMat, towers.length);
		const baseFloor = ctx.groundY - 0.5;
		for (let i = 0; i < towers.length; i += 1) {
			const t = towers[i];
			dummy.position.set(t.x, baseFloor + t.h * 0.5, t.z);
			dummy.rotation.set(0, 0, 0);
			dummy.scale.set(t.w, t.h, t.d);
			dummy.updateMatrix();
			towerInst.setMatrixAt(i, dummy.matrix);

			dummy.position.set(t.x, baseFloor + t.h, t.z);
			dummy.scale.set(t.w + 0.2, 0.5, t.d + 0.2);
			dummy.updateMatrix();
			crownInst.setMatrixAt(i, dummy.matrix);
			crownInst.setColorAt(i, t.col);
		}
		ctx.instancedMeshes.push(towerInst, crownInst);
		ctx.group.add(towerInst, crownInst);
	}
}

/** Builds instanced biome scenery for a circuit with full GPU resource disposal. */
export function buildTrackScenery(
	samples: readonly SplineSample[],
	definition: TrackDefinition,
	options: SceneryOptions = {}
): SceneryHandle {
	const group = new THREE.Group();
	group.name = `scenery-${definition.id}`;
	const geometries: THREE.BufferGeometry[] = [];
	const materials: THREE.Material[] = [];
	const instancedMeshes: THREE.InstancedMesh[] = [];
	const dummy = new THREE.Object3D();

	const ctx: SceneryBuilderContext = {
		samples,
		barrierW: definition.roadHalfWidth + definition.runoffWidth,
		roadHalfW: definition.roadHalfWidth,
		groundY: options.groundY ?? -0.35,
		totalLength: options.totalLength ?? estimateTotalLength(samples),
		definition,
		group,
		geometries,
		materials,
		instancedMeshes
	};

	addCornerChevrons(ctx, dummy);
	addBrakingBoards(ctx, dummy);
	addApexBollards(ctx, dummy);

	if (definition.biome === 'club') {
		addGrandstand(ctx);
		addTreeBiome(ctx, dummy, '#2e5940', false);
	} else if (definition.biome === 'coastal') {
		addTreeBiome(ctx, dummy, '#10b981', true);
	} else if (definition.biome === 'alpine') {
		addTreeBiome(ctx, dummy, '#264339', false);
	} else {
		addMidnightScenery(ctx, dummy);
	}

	return {
		group,
		dispose: () => {
			for (const mesh of instancedMeshes) mesh.dispose();
			for (const geo of geometries) geo.dispose();
			for (const mat of materials) mat.dispose();
		}
	};
}
