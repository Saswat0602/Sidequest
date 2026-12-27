import * as THREE from 'three';
import {
	BUILDING_COUNT,
	GANTRY_COUNT,
	LANE_XS,
	MAX_HAZARD_POOL,
	MAX_PICKUP_POOL,
	MAX_ROADBLOCK_POOL,
	ROAD_WIDTH,
	SEG_COUNT,
	SEG_LEN
} from '#lib/games/midnight-apex/game/constants.js';
import type { DistrictLevelDef, WeatherKind } from '#lib/games/midnight-apex/game/types.js';
import {
	type ResourceBag,
	trackGeo,
	trackMat
} from '#lib/games/midnight-apex/renderer/car-factory.js';

export const MAX_SPARK_INSTANCES = 64;
export const MAX_SPEEDLINE_INSTANCES = 32;
export const MAX_WEATHER_INSTANCES = 120;

export interface RoadSegItem {
	readonly group: THREE.Group;
	z: number;
}

export interface GantryItem {
	readonly group: THREE.Group;
	z: number;
}

export interface BuildingItem {
	readonly group: THREE.Group;
	readonly roadX: number;
	z: number;
}

export interface RoadblockVisual {
	readonly group: THREE.Group;
	readonly barrier: THREE.Mesh;
	readonly laser: THREE.Mesh;
}

export interface PickupVisual {
	readonly mesh: THREE.Mesh;
	readonly mat: THREE.MeshBasicMaterial;
}

export interface HazardVisual {
	readonly group: THREE.Group;
	readonly pad: THREE.Mesh;
	readonly spike: THREE.Mesh;
	readonly mine: THREE.Mesh;
	readonly cone: THREE.Mesh;
}

export interface SparkParticle {
	active: boolean;
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	life: number;
	colorHex: number;
}

export interface SpeedLineItem {
	x: number;
	y: number;
	z: number;
}

export interface WeatherItem {
	x: number;
	y: number;
	z: number;
	speed: number;
}

export interface WorldVisuals {
	readonly roadMat: THREE.MeshStandardMaterial;
	readonly neonAMat: THREE.MeshBasicMaterial;
	readonly neonBMat: THREE.MeshBasicMaterial;
	readonly buildingMat: THREE.MeshStandardMaterial;
	readonly horizonMoonMat: THREE.MeshBasicMaterial;
	readonly roadSegments: RoadSegItem[];
	readonly gantries: GantryItem[];
	readonly buildings: BuildingItem[];
	readonly dashMesh: THREE.InstancedMesh;
	readonly roadblocks: RoadblockVisual[];
	readonly pickups: PickupVisual[];
	readonly hazards: HazardVisual[];
	readonly sparkMesh: THREE.InstancedMesh;
	readonly sparks: SparkParticle[];
	readonly speedLineMesh: THREE.InstancedMesh;
	readonly speedLines: SpeedLineItem[];
	readonly weatherMesh: THREE.InstancedMesh;
	readonly weatherMat: THREE.MeshBasicMaterial;
	readonly weatherItems: WeatherItem[];
	weatherMode: WeatherKind;
}

function createRoadAndGantries(
	scene: THREE.Scene,
	bag: ResourceBag,
	roadMat: THREE.MeshStandardMaterial,
	neonAMat: THREE.MeshBasicMaterial,
	neonBMat: THREE.MeshBasicMaterial
): {
	roadSegments: RoadSegItem[];
	gantries: GantryItem[];
	dashMesh: THREE.InstancedMesh;
} {
	const railMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.62 })
	);
	const deckGeo = trackGeo(bag, new THREE.BoxGeometry(ROAD_WIDTH, 0.5, SEG_LEN + 0.3));
	const barrierGeo = trackGeo(bag, new THREE.BoxGeometry(0.9, 1.25, SEG_LEN + 0.3));
	const stripGeo = trackGeo(bag, new THREE.BoxGeometry(0.16, 0.16, SEG_LEN + 0.2));

	const roadSegments: RoadSegItem[] = [];
	for (let i = 0; i < SEG_COUNT; i += 1) {
		const group = new THREE.Group();
		const deck = new THREE.Mesh(deckGeo, roadMat);
		deck.position.y = -0.25;
		group.add(deck);
		for (let side = 0; side < 2; side += 1) {
			const sign = side === 0 ? -1 : 1;
			const bx = sign * (ROAD_WIDTH * 0.5 + 0.45);
			const barrier = new THREE.Mesh(barrierGeo, railMat);
			barrier.position.set(bx, 0.55, 0);
			const strip = new THREE.Mesh(stripGeo, side === 0 ? neonAMat : neonBMat);
			strip.position.set(bx - sign * 0.46, 0.92, 0);
			group.add(barrier, strip);
		}
		const z = 30 - i * SEG_LEN;
		group.position.z = z;
		scene.add(group);
		roadSegments.push({ group, z });
	}

	const dashGeo = trackGeo(bag, new THREE.BoxGeometry(0.18, 0.04, 5.2));
	const dashMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
	const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, SEG_COUNT * 3);
	dashMesh.frustumCulled = false;
	bag.instanced.push(dashMesh);
	scene.add(dashMesh);

	const gantryMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.4 })
	);
	const pillarGeo = trackGeo(bag, new THREE.BoxGeometry(0.7, 9.5, 0.7));
	const beamGeo = trackGeo(bag, new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 0.75, 0.75));
	const tubeGeo = trackGeo(bag, new THREE.BoxGeometry(ROAD_WIDTH + 0.8, 0.2, 0.22));
	const gantries: GantryItem[] = [];
	for (let i = 0; i < GANTRY_COUNT; i += 1) {
		const group = new THREE.Group();
		const pL = new THREE.Mesh(pillarGeo, gantryMat);
		pL.position.set(-ROAD_WIDTH * 0.5 - 0.8, 4.7, 0);
		const pR = new THREE.Mesh(pillarGeo, gantryMat);
		pR.position.set(ROAD_WIDTH * 0.5 + 0.8, 4.7, 0);
		const beam = new THREE.Mesh(beamGeo, gantryMat);
		beam.position.set(0, 9.4, 0);
		const tube = new THREE.Mesh(tubeGeo, i % 2 === 0 ? neonAMat : neonBMat);
		tube.position.set(0, 8.95, 0);
		group.add(pL, pR, beam, tube);
		const z = -i * 34;
		group.position.z = z;
		scene.add(group);
		gantries.push({ group, z });
	}
	return { roadSegments, gantries, dashMesh };
}

function createSkyline(
	scene: THREE.Scene,
	bag: ResourceBag,
	buildingMat: THREE.MeshStandardMaterial,
	neonAMat: THREE.MeshBasicMaterial,
	neonBMat: THREE.MeshBasicMaterial
): BuildingItem[] {
	const boxGeo = trackGeo(bag, new THREE.BoxGeometry(1, 1, 1));
	const buildings: BuildingItem[] = [];
	for (let i = 0; i < BUILDING_COUNT; i += 1) {
		const side = i % 2 === 0 ? -1 : 1;
		const bw = 7 + ((i * 7) % 11);
		const bh = 22 + ((i * 19) % 56);
		const bd = 8 + ((i * 5) % 10);
		const group = new THREE.Group();
		const body = new THREE.Mesh(boxGeo, buildingMat);
		body.scale.set(bw, bh, bd);
		body.position.y = bh * 0.5 - 4;
		group.add(body);
		const sign = new THREE.Mesh(boxGeo, i % 3 === 0 ? neonBMat : neonAMat);
		sign.scale.set(0.35, bh * 0.72, 0.5);
		sign.position.set(-side * (bw * 0.5 + 0.05), bh * 0.45, 0);
		group.add(sign);
		const roadX = side * (ROAD_WIDTH * 0.5 + 10 + ((i * 11) % 18));
		const z = 20 - Math.floor(i / 2) * 19;
		group.position.set(roadX, 0, z);
		scene.add(group);
		buildings.push({ group, roadX, z });
	}
	return buildings;
}

export function buildWorldVisuals(scene: THREE.Scene, bag: ResourceBag): WorldVisuals {
	const roadMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.34, metalness: 0.28 })
	);
	const neonAMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
	const neonBMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xf472b6 }));
	const buildingMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.3 })
	);
	const horizonMoonMat = trackMat(
		bag,
		new THREE.MeshBasicMaterial({
			color: 0xf43f5e,
			transparent: true,
			opacity: 0.32,
			fog: false
		})
	);
	const moon = new THREE.Mesh(trackGeo(bag, new THREE.CircleGeometry(46, 32)), horizonMoonMat);
	moon.position.set(0, 42, -310);
	scene.add(moon);

	const { roadSegments, gantries, dashMesh } = createRoadAndGantries(
		scene,
		bag,
		roadMat,
		neonAMat,
		neonBMat
	);
	const buildings = createSkyline(scene, bag, buildingMat, neonAMat, neonBMat);

	// Pooled Laser Roadblocks
	const rbGeo = trackGeo(bag, new THREE.BoxGeometry(4.3, 1.35, 0.8));
	const rbMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
	const laserGeo = trackGeo(bag, new THREE.BoxGeometry(4.5, 0.16, 0.16));
	const laserMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xff1e42 }));
	const roadblocks: RoadblockVisual[] = [];
	for (let i = 0; i < MAX_ROADBLOCK_POOL; i += 1) {
		const group = new THREE.Group();
		const barrier = new THREE.Mesh(rbGeo, rbMat);
		barrier.position.y = 0.7;
		const laser = new THREE.Mesh(laserGeo, laserMat);
		laser.position.y = 1.48;
		group.add(barrier, laser);
		group.visible = false;
		scene.add(group);
		roadblocks.push({ group, barrier, laser });
	}

	// Pooled Pickups
	const pickupGeo = trackGeo(bag, new THREE.OctahedronGeometry(0.95, 0));
	const pickups: PickupVisual[] = [];
	for (let i = 0; i < MAX_PICKUP_POOL; i += 1) {
		const mat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
		const mesh = new THREE.Mesh(pickupGeo, mat);
		mesh.visible = false;
		scene.add(mesh);
		pickups.push({ mesh, mat });
	}

	// Pooled Hazards
	const padGeo = trackGeo(bag, new THREE.BoxGeometry(3.2, 0.08, 6.2));
	const padMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
	const spikeGeo = trackGeo(bag, new THREE.BoxGeometry(3.6, 0.25, 0.65));
	const spikeMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
	const mineGeo = trackGeo(bag, new THREE.CylinderGeometry(1.1, 1.1, 0.28, 6));
	const mineMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
	const coneGeo = trackGeo(bag, new THREE.ConeGeometry(0.55, 1.35, 6));
	const coneMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
	const hazards: HazardVisual[] = [];
	for (let i = 0; i < MAX_HAZARD_POOL; i += 1) {
		const group = new THREE.Group();
		const pad = new THREE.Mesh(padGeo, padMat);
		pad.position.y = 0.06;
		const spike = new THREE.Mesh(spikeGeo, spikeMat);
		spike.position.y = 0.14;
		const mine = new THREE.Mesh(mineGeo, mineMat);
		mine.position.y = 0.22;
		const cone = new THREE.Mesh(coneGeo, coneMat);
		cone.position.y = 0.68;
		group.add(pad, spike, mine, cone);
		group.visible = false;
		scene.add(group);
		hazards.push({ group, pad, spike, mine, cone });
	}

	// Instanced sparks
	const sparkMesh = new THREE.InstancedMesh(
		trackGeo(bag, new THREE.BoxGeometry(0.24, 0.24, 0.65)),
		trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xffffff })),
		MAX_SPARK_INSTANCES
	);
	sparkMesh.frustumCulled = false;
	bag.instanced.push(sparkMesh);
	scene.add(sparkMesh);
	const sparks: SparkParticle[] = Array.from({ length: MAX_SPARK_INSTANCES }, () => ({
		active: false,
		x: 0,
		y: 0,
		z: 0,
		vx: 0,
		vy: 0,
		vz: 0,
		life: 0,
		colorHex: 0xfde047
	}));

	// Instanced speed lines
	const speedLineMesh = new THREE.InstancedMesh(
		trackGeo(bag, new THREE.BoxGeometry(0.06, 0.06, 6.5)),
		trackMat(
			bag,
			new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55 })
		),
		MAX_SPEEDLINE_INSTANCES
	);
	speedLineMesh.frustumCulled = false;
	bag.instanced.push(speedLineMesh);
	scene.add(speedLineMesh);
	const speedLines: SpeedLineItem[] = Array.from({ length: MAX_SPEEDLINE_INSTANCES }, (_, i) => ({
		x: ((i * 7) % 28) - 14,
		y: 1 + ((i * 3) % 7),
		z: -20 - i * 6
	}));

	// Instanced weather particles
	const weatherMat = trackMat(
		bag,
		new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.45 })
	);
	const weatherMesh = new THREE.InstancedMesh(
		trackGeo(bag, new THREE.BoxGeometry(0.08, 1.4, 0.08)),
		weatherMat,
		MAX_WEATHER_INSTANCES
	);
	weatherMesh.frustumCulled = false;
	bag.instanced.push(weatherMesh);
	scene.add(weatherMesh);
	const weatherItems: WeatherItem[] = Array.from({ length: MAX_WEATHER_INSTANCES }, (_, i) => ({
		x: ((i * 13) % 52) - 26,
		y: (i * 1.7) % 22,
		z: -5 - ((i * 9) % 140),
		speed: 14 + (i % 7) * 2
	}));

	return {
		roadMat,
		neonAMat,
		neonBMat,
		buildingMat,
		horizonMoonMat,
		roadSegments,
		gantries,
		buildings,
		dashMesh,
		roadblocks,
		pickups,
		hazards,
		sparkMesh,
		sparks,
		speedLineMesh,
		speedLines,
		weatherMesh,
		weatherMat,
		weatherItems,
		weatherMode: 'clear'
	};
}

export function applyDistrictBiome(
	scene: THREE.Scene,
	world: WorldVisuals,
	district: DistrictLevelDef
): void {
	scene.background = new THREE.Color(district.skyHex);
	if (scene.fog instanceof THREE.FogExp2) {
		scene.fog.color.setHex(district.fogHex);
		scene.fog.density = district.fogDensity;
	}
	world.roadMat.color.setHex(district.roadHex);
	world.roadMat.roughness = district.roadRoughness;
	world.neonAMat.color.setHex(district.neonAHex);
	world.neonBMat.color.setHex(district.neonBHex);
	world.buildingMat.color.setHex(district.buildingHex);
	world.horizonMoonMat.color.setHex(district.neonBHex);
	world.weatherMode = district.weather;
	world.weatherMesh.visible = district.weather !== 'clear';
	if (district.weather === 'rain') {
		world.weatherMat.color.setHex(0x93c5fd);
		world.weatherMat.opacity = 0.42;
	} else if (district.weather === 'embers') {
		world.weatherMat.color.setHex(0xfb923c);
		world.weatherMat.opacity = 0.72;
	} else if (district.weather === 'stars') {
		world.weatherMat.color.setHex(0xfef08a);
		world.weatherMat.opacity = 0.65;
	} else {
		world.weatherMat.color.setHex(district.neonAHex);
		world.weatherMat.opacity = 0.28;
	}
}

export { LANE_XS };
