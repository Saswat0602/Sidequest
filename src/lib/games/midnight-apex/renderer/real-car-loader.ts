import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
	AvailableCarsManifest,
	CarModelRef,
	ModelAssetRef,
	PoliceModelRef
} from '#lib/games/midnight-apex/game/types.js';
import { isPlainRecord } from '#lib/platform/storage/json-storage.js';

export interface LoadedCarRig {
	readonly id: string;
	readonly root: THREE.Group;
	readonly model: THREE.Object3D;
	readonly wheels: THREE.Object3D[];
	readonly frontWheels: THREE.Object3D[];
	readonly brakeLights: THREE.MeshStandardMaterial[];
	readonly bodyMaterials: THREE.MeshPhysicalMaterial[];
	readonly baseBodyColors: THREE.Color[];
	readonly wheelRadius: number;
	readonly bounds: THREE.Vector3;
	readonly isF1: boolean;
}

export interface RealCarLoaderOptions {
	readonly basePath?: string;
	readonly manifestPath?: string;
	readonly dracoDecoderPath?: string;
	readonly maxCachedCars?: number;
	readonly castShadow?: boolean;
}

export interface AncestorNode {
	readonly parent: AncestorNode | null;
}

export interface EvictionPlan {
	readonly nextOrder: string[];
	readonly evictIds: string[];
}

export function hasTrackedAncestor(
	node: AncestorNode,
	tracked: ReadonlySet<AncestorNode>
): boolean {
	let cursor: AncestorNode | null = node.parent;
	while (cursor !== null) {
		if (tracked.has(cursor)) return true;
		cursor = cursor.parent;
	}
	return false;
}

/**
 * Compute LRU eviction list while guaranteeing pinned IDs (player, active cops, boss)
 * are never evicted and never silently dropped from LRU order.
 */
export function selectEvictionIds(
	lruOrder: readonly string[],
	maxCached: number,
	pinnedIds: ReadonlySet<string>
): EvictionPlan {
	const nextOrder = [...lruOrder];
	const evictIds: string[] = [];
	if (nextOrder.length <= maxCached) return { nextOrder, evictIds };

	let excess = nextOrder.length - maxCached;
	let i = 0;
	while (excess > 0 && i < nextOrder.length) {
		const id = nextOrder[i];
		if (pinnedIds.has(id)) {
			i += 1;
			continue;
		}
		evictIds.push(id);
		nextOrder.splice(i, 1);
		excess -= 1;
	}
	return { nextOrder, evictIds };
}

export function computeModelNormalization(
	rawSize: { readonly x: number; readonly y: number; readonly z: number },
	targetLengthM: number,
	flipY180?: boolean
): { readonly rotY: number; readonly scale: number } {
	const rotateQuarter = rawSize.x > rawSize.z * 1.15;
	const rotY = (rotateQuarter ? Math.PI * 0.5 : 0) + (flipY180 === true ? Math.PI : 0);
	const alignedLength = Math.max(rotateQuarter ? rawSize.x : rawSize.z, 0.001);
	const desired = targetLengthM > 0 ? targetLengthM : 4.7;
	return { rotY, scale: desired / alignedLength };
}

const DEFAULT_CAR_MODELS_BASE = '/models/cars/';

/**
 * Normalize an optional CDN base URL (e.g. Cloudflare R2 bucket root or /models/cars path)
 * into a trailing-slash base path. Rejects non-http(s) and protocol-relative inputs.
 */
export function resolveCarModelsBasePath(rawUrl?: string): string {
	const trimmed = rawUrl?.trim();
	if (!trimmed) return DEFAULT_CAR_MODELS_BASE;
	if (trimmed.startsWith('/')) {
		if (trimmed.startsWith('//')) return DEFAULT_CAR_MODELS_BASE;
		return `${trimmed.replace(/\/+$/, '')}/`;
	}
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
			return DEFAULT_CAR_MODELS_BASE;
		}
		const cleanPath = parsed.pathname.replace(/\/+$/, '');
		const suffix = cleanPath === '' ? '/models/cars' : cleanPath;
		return `${parsed.origin}${suffix}/`;
	} catch {
		return DEFAULT_CAR_MODELS_BASE;
	}
}

/**
 * Resolve a manifest thumbnail path against the active models base path so root-relative
 * `/models/cars/thumbs/*.png` entries load cleanly from an external CDN origin.
 */
export function resolveCarThumbUrl(thumb: string, basePath: string): string {
	const clean = thumb.trim();
	if (!clean) return clean;
	if (clean.startsWith('https://') || clean.startsWith('http://')) return clean;
	const base = resolveCarModelsBasePath(basePath);
	if (clean.startsWith(DEFAULT_CAR_MODELS_BASE)) {
		return `${base}${clean.slice(DEFAULT_CAR_MODELS_BASE.length)}`;
	}
	if (clean.startsWith('/')) return clean;
	return `${base}${clean}`;
}

function createEmptyManifest(): AvailableCarsManifest {
	return { schemaVersion: 1, readyCount: 0, missingCount: 0, cars: [], police: [] };
}

function parseCarRef(raw: unknown, basePath: string): CarModelRef | null {
	if (!isPlainRecord(raw)) return null;
	if (typeof raw.id !== 'string' || typeof raw.file !== 'string') return null;
	if (typeof raw.targetLengthM !== 'number' || !Number.isFinite(raw.targetLengthM)) return null;
	return {
		id: raw.id,
		file: raw.file,
		fileSizeKB: typeof raw.fileSizeKB === 'number' ? raw.fileSizeKB : 0,
		targetLengthM: raw.targetLengthM,
		isF1: raw.isF1 === true,
		flipY180: raw.flipY180 === true ? true : undefined,
		thumb: typeof raw.thumb === 'string' ? resolveCarThumbUrl(raw.thumb, basePath) : undefined
	};
}

function parsePoliceRef(raw: unknown, basePath: string): PoliceModelRef | null {
	if (!isPlainRecord(raw)) return null;
	if (typeof raw.id !== 'string' || typeof raw.file !== 'string') return null;
	return {
		id: raw.id,
		file: raw.file,
		name: typeof raw.name === 'string' ? raw.name : undefined,
		fileSizeKB: typeof raw.fileSizeKB === 'number' ? raw.fileSizeKB : undefined,
		targetLengthM:
			typeof raw.targetLengthM === 'number' && Number.isFinite(raw.targetLengthM)
				? raw.targetLengthM
				: 4.85,
		isF1: raw.isF1 === true,
		flipY180: raw.flipY180 === true ? true : undefined,
		thumb: typeof raw.thumb === 'string' ? resolveCarThumbUrl(raw.thumb, basePath) : undefined
	};
}

function collectMaterialTextures(
	mat: THREE.Material,
	protectedTex: THREE.Texture | null,
	out: Set<THREE.Texture>
): void {
	if (!(mat instanceof THREE.MeshStandardMaterial)) return;
	const candidates: readonly (THREE.Texture | null | undefined)[] = [
		mat.map,
		mat.normalMap,
		mat.roughnessMap,
		mat.metalnessMap,
		mat.emissiveMap,
		mat.aoMap,
		mat.alphaMap,
		mat.bumpMap,
		mat.envMap,
		mat instanceof THREE.MeshPhysicalMaterial ? mat.clearcoatMap : null,
		mat instanceof THREE.MeshPhysicalMaterial ? mat.clearcoatNormalMap : null,
		mat instanceof THREE.MeshPhysicalMaterial ? mat.clearcoatRoughnessMap : null
	];
	for (const tex of candidates) {
		if (tex && tex !== protectedTex) out.add(tex);
	}
}

function hideSketchfabArtifacts(model: THREE.Object3D): void {
	const propBox = new THREE.Box3();
	const propSize = new THREE.Vector3();
	const propCenter = new THREE.Vector3();
	const candidates: Array<{
		mesh: THREE.Mesh;
		cx: number;
		cy: number;
		cz: number;
		maxDim: number;
	}> = [];

	model.updateMatrixWorld(true);
	model.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		const mesh = obj as THREE.Mesh;
		const meshName = mesh.name.toLowerCase();
		// Hide Sketchfab studio backdrops and protruding FBX headlight/taillight glow bars.
		if (
			/(^|[_\-\s])(floor|ground|backdrop|studio|shadow_?plane|stage|platform)([_\-\s\d]|$)/.test(
				meshName
			) ||
			/lights_.*glow/.test(meshName)
		) {
			mesh.visible = false;
			return;
		}
		propBox.setFromObject(mesh);
		if (propBox.isEmpty()) return;
		propBox.getSize(propSize);
		propBox.getCenter(propCenter);
		const maxDim = Math.max(propSize.x, propSize.y, propSize.z);
		if (
			propSize.y < maxDim * 0.015 &&
			propSize.x > 0 &&
			propSize.z > 0 &&
			(meshName.includes('plane') || meshName.includes('shadow'))
		) {
			mesh.visible = false;
			return;
		}
		candidates.push({ mesh, cx: propCenter.x, cy: propCenter.y, cz: propCenter.z, maxDim });
	});

	// Cull stray distant scene nodes (e.g. Huracan EVO export node at z=881) using median cluster.
	if (candidates.length >= 6) {
		const median = (arr: number[]): number => {
			const s = [...arr].sort((a, b) => a - b);
			return s[Math.floor(s.length * 0.5)];
		};
		const mx = median(candidates.map((c) => c.cx));
		const my = median(candidates.map((c) => c.cy));
		const mz = median(candidates.map((c) => c.cz));
		// Only cull true stray export nodes far outside the car's own cluster (scaled by car size, never raw 100cm!).
		const medDim = Math.max(0.05, median(candidates.map((c) => c.maxDim)));
		const dists = candidates.map((c) => Math.hypot(c.cx - mx, c.cy - my, c.cz - mz));
		const medDist = Math.max(0.5, median(dists));
		const limit = Math.max(medDist * 8.0, medDim * 12.0);
		for (let i = 0; i < candidates.length; i += 1) {
			if (dists[i] > limit) {
				candidates[i].mesh.visible = false;
			}
		}
	}
}

function normalizeAttrToFloat32(
	attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
	itemSize: number
): THREE.BufferAttribute {
	const count = attr.count;
	const arr = new Float32Array(count * itemSize);
	for (let i = 0; i < count; i += 1) {
		const base = i * itemSize;
		arr[base] = attr.getX(i);
		if (itemSize >= 2) arr[base + 1] = attr.getY(i);
		if (itemSize >= 3) arr[base + 2] = attr.getZ(i);
	}
	return new THREE.BufferAttribute(arr, itemSize);
}

function batchStaticMeshesByMaterial(
	targetParent: THREE.Object3D,
	scanRoot: THREE.Object3D,
	skipSubtrees: ReadonlySet<THREE.Object3D> | null,
	castShadow: boolean
): void {
	targetParent.updateMatrixWorld(true);
	const parentInv = targetParent.matrixWorld.clone().invert();
	const groups = new Map<string, { mat: THREE.Material; meshes: THREE.Mesh[] }>();
	const toRemove: THREE.Mesh[] = [];

	scanRoot.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
		if (skipSubtrees && (skipSubtrees.has(obj) || hasTrackedAncestor(obj, skipSubtrees))) return;
		const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
		if (Array.isArray(mesh.material)) return;
		const srcGeo = mesh.geometry;
		if (!srcGeo?.attributes.position) return;

		const hasNorm = Boolean(srcGeo.attributes.normal);
		const hasUv = Boolean(srcGeo.attributes.uv);
		const key = `${mesh.material.uuid}|${hasNorm ? 1 : 0}|${hasUv ? 1 : 0}`;
		let bucket = groups.get(key);
		if (!bucket) {
			bucket = { mat: mesh.material, meshes: [] };
			groups.set(key, bucket);
		}
		bucket.meshes.push(mesh);
	});

	const rel = new THREE.Matrix4();
	for (const bucket of groups.values()) {
		if (bucket.meshes.length < 2) continue;
		const prepared: THREE.BufferGeometry[] = [];
		for (const mesh of bucket.meshes) {
			const g = mesh.geometry.clone();
			rel.multiplyMatrices(parentInv, mesh.matrixWorld);
			g.applyMatrix4(rel);
			const nonIdx = g.index ? g.toNonIndexed() : g;
			if (nonIdx !== g) g.dispose();

			const clean = new THREE.BufferGeometry();
			const posAttr = nonIdx.getAttribute('position');
			clean.setAttribute('position', normalizeAttrToFloat32(posAttr, 3));
			const normAttr = nonIdx.getAttribute('normal');
			if (normAttr) clean.setAttribute('normal', normalizeAttrToFloat32(normAttr, 3));
			const uvAttr = nonIdx.getAttribute('uv');
			if (uvAttr) clean.setAttribute('uv', normalizeAttrToFloat32(uvAttr, 2));
			nonIdx.dispose();
			prepared.push(clean);
		}
		const merged = mergeGeometries(prepared, false);
		for (const g of prepared) g.dispose();
		if (!merged) continue;
		const combined = new THREE.Mesh(merged, bucket.mat);
		combined.castShadow = castShadow;
		combined.receiveShadow = castShadow;
		targetParent.add(combined);
		for (const mesh of bucket.meshes) toRemove.push(mesh);
	}

	const oldGeos = new Set<THREE.BufferGeometry>();
	for (const mesh of toRemove) {
		if (mesh.geometry) oldGeos.add(mesh.geometry);
		mesh.parent?.remove(mesh);
	}
	for (const g of oldGeos) g.dispose();
}

export class RealCarLoader {
	private readonly gltfLoader: GLTFLoader;
	private readonly dracoLoader: DRACOLoader;
	private readonly basePath: string;
	private readonly manifestPath: string;
	private readonly maxCachedCars: number;
	private readonly castShadow: boolean;
	private envRT: THREE.WebGLRenderTarget | null = null;
	private envScene: THREE.Scene | null = null;
	private manifest: AvailableCarsManifest | null = null;
	private readonly carMap = new Map<string, CarModelRef>();
	private readonly policeMap = new Map<string, PoliceModelRef>();
	private readonly cache = new Map<string, LoadedCarRig>();
	private readonly inFlight = new Map<string, Promise<LoadedCarRig>>();
	private lruOrder: string[] = [];
	private disposed = false;

	constructor(options?: RealCarLoaderOptions) {
		this.basePath = resolveCarModelsBasePath(options?.basePath);
		this.manifestPath = options?.manifestPath ?? `${this.basePath}available-cars.json`;
		this.maxCachedCars = options?.maxCachedCars ?? 4;
		this.castShadow = options?.castShadow === true;

		this.dracoLoader = new DRACOLoader();
		this.dracoLoader.setDecoderPath(options?.dracoDecoderPath ?? '/draco/gltf/');
		this.gltfLoader = new GLTFLoader();
		this.gltfLoader.setDRACOLoader(this.dracoLoader);
	}

	public setupEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
		if (this.disposed) return;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 0.96;
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		const pmrem = new THREE.PMREMGenerator(renderer);
		const room = new RoomEnvironment();
		this.envRT = pmrem.fromScene(room, 0.04);
		this.envScene = scene;
		scene.environment = this.envRT.texture;
		// Keep night asphalt and city towers moody; glossy car materials boost via envMapIntensity.
		scene.environmentIntensity = 0.24;
		room.dispose();
		pmrem.dispose();
	}

	public async loadManifest(signal?: AbortSignal): Promise<AvailableCarsManifest> {
		if (this.manifest) return this.manifest;
		try {
			const res = await fetch(this.manifestPath, { signal });
			if (!res.ok) return this.storeManifest(createEmptyManifest());
			const raw: unknown = await res.json();
			if (!isPlainRecord(raw) || raw.schemaVersion !== 1) {
				return this.storeManifest(createEmptyManifest());
			}
			const cars = Array.isArray(raw.cars)
				? raw.cars
						.map((x) => parseCarRef(x, this.basePath))
						.filter((x): x is CarModelRef => x !== null)
				: [];
			const police = Array.isArray(raw.police)
				? raw.police
						.map((x) => parsePoliceRef(x, this.basePath))
						.filter((x): x is PoliceModelRef => x !== null)
				: [];
			return this.storeManifest({
				schemaVersion: 1,
				readyCount:
					typeof raw.readyCount === 'number' ? raw.readyCount : cars.length + police.length,
				missingCount: typeof raw.missingCount === 'number' ? raw.missingCount : 0,
				cars,
				police
			});
		} catch {
			return this.storeManifest(createEmptyManifest());
		}
	}

	private storeManifest(manifest: AvailableCarsManifest): AvailableCarsManifest {
		this.manifest = manifest;
		this.carMap.clear();
		this.policeMap.clear();
		for (const c of manifest.cars) this.carMap.set(c.id, c);
		for (const p of manifest.police) this.policeMap.set(p.id, p);
		return manifest;
	}

	public getCarModelRef(id: string): CarModelRef | null {
		return this.carMap.get(id) ?? null;
	}

	public getPoliceModelRef(id: string): PoliceModelRef | null {
		return this.policeMap.get(id) ?? null;
	}

	public async loadModel(
		entry: ModelAssetRef & { readonly isF1?: boolean },
		pinnedIds: ReadonlySet<string>,
		paintOverrideHex?: number | null,
		fallbackBodyHex?: number | null
	): Promise<LoadedCarRig> {
		if (this.disposed) throw new Error('RealCarLoader disposed');
		const existing = this.cache.get(entry.id);
		if (existing) {
			this.touchLRU(entry.id);
			this.applyPaintOverride(existing, paintOverrideHex ?? null);
			return existing;
		}
		const pending = this.inFlight.get(entry.id);
		if (pending) {
			const rig = await pending;
			this.applyPaintOverride(rig, paintOverrideHex ?? null);
			return rig;
		}

		const promise = this.loadInternal(
			entry,
			pinnedIds,
			paintOverrideHex ?? null,
			fallbackBodyHex ?? null
		);
		this.inFlight.set(entry.id, promise);
		try {
			return await promise;
		} finally {
			this.inFlight.delete(entry.id);
		}
	}

	private async loadInternal(
		entry: ModelAssetRef & { readonly isF1?: boolean },
		pinnedIds: ReadonlySet<string>,
		paintOverrideHex: number | null,
		fallbackBodyHex: number | null
	): Promise<LoadedCarRig> {
		const isF1 = entry.isF1 === true;
		const gltf = await this.gltfLoader.loadAsync(this.basePath + entry.file);
		const root = new THREE.Group();
		const model = gltf.scene;
		root.add(model);

		if (this.disposed) {
			this.disposeObject(root);
			throw new Error('RealCarLoader disposed during GLB load');
		}

		hideSketchfabArtifacts(model);

		const computeVisibleBounds = (target: THREE.Object3D): THREE.Box3 => {
			const box = new THREE.Box3();
			const childBox = new THREE.Box3();
			target.updateMatrixWorld(true);
			target.traverse((obj) => {
				if (!obj.visible || !(obj instanceof THREE.Mesh)) return;
				childBox.setFromObject(obj);
				if (!childBox.isEmpty()) box.union(childBox);
			});
			return box.isEmpty() ? new THREE.Box3().setFromObject(target) : box;
		};

		const rawBox = computeVisibleBounds(model);
		const rawSize = rawBox.getSize(new THREE.Vector3());
		const norm = computeModelNormalization(rawSize, entry.targetLengthM, entry.flipY180);
		model.rotation.y = norm.rotY;
		model.scale.setScalar(norm.scale);
		model.updateMatrixWorld(true);

		const finalBox = computeVisibleBounds(model);
		const center = finalBox.getCenter(new THREE.Vector3());
		model.position.x -= center.x;
		model.position.z -= center.z;
		model.position.y -= finalBox.min.y;
		model.updateMatrixWorld(true);

		const bounds = finalBox.getSize(new THREE.Vector3());
		const wheels: THREE.Object3D[] = [];
		const frontWheels: THREE.Object3D[] = [];
		const wheelSet = new Set<THREE.Object3D>();
		const brakeLights: THREE.MeshStandardMaterial[] = [];
		const bodyMaterials: THREE.MeshPhysicalMaterial[] = [];
		const baseBodyColors: THREE.Color[] = [];
		const wpScratch = new THREE.Vector3();
		const replacedMats = new Set<THREE.Material>();
		const upgradedCache = new Map<THREE.Material, THREE.Material>();

		model.traverse((obj) => {
			const lower = obj.name.toLowerCase();
			if (/wheel|rim|tyre|tire/.test(lower) && !wheelSet.has(obj)) {
				if (!hasTrackedAncestor(obj, wheelSet)) {
					wheelSet.add(obj);
					wheels.push(obj);
					obj.getWorldPosition(wpScratch);
					if (wpScratch.z < 0) frontWheels.push(obj);
				}
			}

			if (!(obj instanceof THREE.Mesh)) return;
			const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
			mesh.castShadow = this.castShadow;
			mesh.receiveShadow = this.castShadow;

			const mats: THREE.Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
			const upgraded = mats.map((m) => {
				const cached = upgradedCache.get(m);
				if (cached) return cached;
				const next = this.upgradeMaterial(
					m,
					mesh.name,
					isF1,
					paintOverrideHex,
					brakeLights,
					bodyMaterials,
					baseBodyColors,
					replacedMats
				);
				upgradedCache.set(m, next);
				return next;
			});
			mesh.material = Array.isArray(mesh.material) ? upgraded : upgraded[0];
		});

		// Auto-tint untextured white-clay source models (e.g. AE86, Challenger, Mustang, W15 F1)
		// using the car's catalog color so they read sleek and metallic instead of flat white.
		if (bodyMaterials.length === 0 && fallbackBodyHex !== null) {
			const whiteCounts = new Map<THREE.MeshStandardMaterial, number>();
			model.traverse((obj) => {
				if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
				const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
				const mats: THREE.Material[] = Array.isArray(mesh.material)
					? mesh.material
					: [mesh.material];
				for (const m of mats) {
					if (!(m instanceof THREE.MeshStandardMaterial) || m.map) continue;
					const mn = m.name.toLowerCase();
					if (/(glass|window|tyre|tire|wheel|rim|light|brake|rubber|carbon)/.test(mn)) continue;
					if (m.color.r > 0.85 && m.color.g > 0.85 && m.color.b > 0.85) {
						whiteCounts.set(m, (whiteCounts.get(m) ?? 0) + 1);
					}
				}
			});
			const sortedWhite = [...whiteCounts.entries()].sort((a, b) => b[1] - a[1]);
			if (sortedWhite.length > 0) {
				const targetWhite = sortedWhite[0][0];
				const tintHex = paintOverrideHex ?? fallbackBodyHex;
				const baseColor = new THREE.Color(fallbackBodyHex);
				const phys = new THREE.MeshPhysicalMaterial({
					color: new THREE.Color(tintHex),
					metalness: isF1 ? 0.58 : 0.68,
					roughness: isF1 ? 0.24 : 0.2,
					clearcoat: 1.0,
					clearcoatRoughness: 0.08,
					envMapIntensity: 1.4
				});
				model.traverse((obj) => {
					if (!(obj instanceof THREE.Mesh)) return;
					const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
					if (Array.isArray(mesh.material)) {
						mesh.material = mesh.material.map((m) => (m === targetWhite ? phys : m));
					} else if (mesh.material === targetWhite) {
						mesh.material = phys;
					}
				});
				bodyMaterials.push(phys);
				baseBodyColors.push(baseColor);
				replacedMats.add(targetWhite);
			}
		}

		for (const oldMat of replacedMats) oldMat.dispose();
		// Merge static non-wheel meshes by material AND merge multi-part wheel assemblies inside their own pivot.
		batchStaticMeshesByMaterial(root, model, wheelSet, this.castShadow);
		for (const wheelObj of wheels) {
			if (wheelObj.children.length > 0) {
				batchStaticMeshesByMaterial(wheelObj, wheelObj, null, this.castShadow);
			}
		}

		const rig: LoadedCarRig = {
			id: entry.id,
			root,
			model,
			wheels,
			frontWheels,
			brakeLights,
			bodyMaterials,
			baseBodyColors,
			wheelRadius: isF1 ? 0.36 : 0.34,
			bounds,
			isF1
		};
		this.cache.set(entry.id, rig);
		this.touchLRU(entry.id);
		const pins = new Set<string>(pinnedIds);
		pins.add(entry.id);
		this.evictIfNeeded(pins);
		return rig;
	}

	private upgradeMaterial(
		m: THREE.Material,
		objName: string,
		isF1: boolean,
		paintOverrideHex: number | null,
		brakeLights: THREE.MeshStandardMaterial[],
		bodyMaterials: THREE.MeshPhysicalMaterial[],
		baseBodyColors: THREE.Color[],
		replacedMats: Set<THREE.Material>
	): THREE.Material {
		if (!(m instanceof THREE.MeshStandardMaterial)) return m;
		const matName = m.name.toLowerCase();
		const mName = `${matName} ${objName.toLowerCase()}`;

		// Word-bounded match prevents matching "detail", "brake_disc", or "brake_caliper".
		const isTailLight =
			/(?:^|[_\-\s])(taillight|tail_light|brakelight|brake_light|rear_light|rearlight)s?(?:$|[_\-\s\d])/.test(
				matName
			) || /(?:taillight|brakelight|rear_?light)/.test(objName.toLowerCase());
		if (isTailLight && !/(disc|caliper|pad|rotor)/.test(mName)) {
			m.emissive.setHex(0xff1133);
			m.emissiveIntensity = 1.6;
			brakeLights.push(m);
			return m;
		}

		if (
			/(?:^|[_\-\s])(glass|window|windshield|visor)s?(?:$|[_\-\s\d])/.test(matName) &&
			!/(body|paint|chassis|metal|tyre|tire|wheel)/.test(matName)
		) {
			// Specular translucent glass avoids Three.js transmission's full-scene opaque extra pass.
			replacedMats.add(m);
			return new THREE.MeshPhysicalMaterial({
				color: 0x080d18,
				metalness: 0.18,
				roughness: 0.05,
				transparent: true,
				opacity: 0.72,
				envMapIntensity: 1.6
			});
		}

		if (/(?:^|[_\-\s])(body|paint|carpaint|chassis|exterior|livery|car_?body)/.test(matName)) {
			const baseColor = m.color.clone();
			const phys = new THREE.MeshPhysicalMaterial({
				color: paintOverrideHex !== null ? new THREE.Color(paintOverrideHex) : baseColor.clone(),
				map: m.map,
				normalMap: m.normalMap,
				roughnessMap: m.roughnessMap,
				metalnessMap: m.metalnessMap,
				metalness: isF1 ? 0.55 : 0.72,
				roughness: isF1 ? 0.22 : 0.16,
				clearcoat: 1.0,
				clearcoatRoughness: 0.06,
				envMapIntensity: 1.5
			});
			bodyMaterials.push(phys);
			baseBodyColors.push(baseColor);
			replacedMats.add(m);
			return phys;
		}

		m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.15);
		return m;
	}

	public applyPaintOverride(rig: LoadedCarRig, paintOverrideHex: number | null): void {
		for (let i = 0; i < rig.bodyMaterials.length; i += 1) {
			const mat = rig.bodyMaterials[i];
			if (paintOverrideHex !== null) mat.color.setHex(paintOverrideHex);
			else mat.color.copy(rig.baseBodyColors[i]);
		}
	}

	public animateRig(
		rig: LoadedCarRig,
		speedMps: number,
		steerRad: number,
		braking: boolean,
		dt: number
	): void {
		const dAngle = (speedMps / rig.wheelRadius) * dt;
		for (let i = 0; i < rig.wheels.length; i += 1) {
			rig.wheels[i].rotation.x -= dAngle;
		}
		const maxSteer = rig.isF1 ? 0.28 : 0.38;
		const clampedSteer = Math.max(-maxSteer, Math.min(maxSteer, steerRad));
		for (let i = 0; i < rig.frontWheels.length; i += 1) {
			rig.frontWheels[i].rotation.y = clampedSteer;
		}
		const emissiveTarget = braking ? 4.2 : 1.3;
		for (let i = 0; i < rig.brakeLights.length; i += 1) {
			rig.brakeLights[i].emissiveIntensity = emissiveTarget;
		}
	}

	public captureGarageCardPng(
		renderer: THREE.WebGLRenderer,
		rig: LoadedCarRig,
		width = 640,
		height = 360
	): string {
		const thumbScene = new THREE.Scene();
		if (this.envRT) thumbScene.environment = this.envRT.texture;
		const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
		keyLight.position.set(5, 7, 5);
		const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
		rimLight.position.set(-6, 3, -5);
		thumbScene.add(keyLight, rimLight);

		const clone = rig.root.clone(true);
		thumbScene.add(clone);

		const cam = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
		const dist = rig.isF1 ? 6.6 : 5.7;
		cam.position.set(dist * 0.72, 1.85, dist * 0.68);
		cam.lookAt(0, 0.55, 0);

		const prevSize = renderer.getSize(new THREE.Vector2());
		const prevPixelRatio = renderer.getPixelRatio();
		const prevColor = renderer.getClearColor(new THREE.Color());
		const prevAlpha = renderer.getClearAlpha();

		try {
			renderer.setPixelRatio(1);
			renderer.setSize(width, height, false);
			renderer.setClearColor(0x000000, 0);
			renderer.render(thumbScene, cam);
			return renderer.domElement.toDataURL('image/png');
		} finally {
			renderer.setPixelRatio(prevPixelRatio);
			renderer.setSize(prevSize.x, prevSize.y, false);
			renderer.setClearColor(prevColor, prevAlpha);
			thumbScene.remove(clone, keyLight, rimLight);
			keyLight.dispose();
			rimLight.dispose();
		}
	}

	public pruneUnpinned(pinnedIds: ReadonlySet<string>): void {
		this.evictIfNeeded(pinnedIds);
	}

	private touchLRU(id: string): void {
		this.lruOrder = this.lruOrder.filter((x) => x !== id);
		this.lruOrder.push(id);
	}

	private evictIfNeeded(pinnedIds: ReadonlySet<string>): void {
		const plan = selectEvictionIds(this.lruOrder, this.maxCachedCars, pinnedIds);
		this.lruOrder = plan.nextOrder;
		for (const id of plan.evictIds) {
			const rig = this.cache.get(id);
			if (!rig) continue;
			this.disposeObject(rig.root);
			this.cache.delete(id);
		}
	}

	private disposeObject(root: THREE.Object3D): void {
		const geometries = new Set<THREE.BufferGeometry>();
		const materials = new Set<THREE.Material>();
		const textures = new Set<THREE.Texture>();
		const envTex = this.envRT?.texture ?? null;

		root.traverse((obj) => {
			if (!(obj instanceof THREE.Mesh)) return;
			const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
			if (mesh.geometry) geometries.add(mesh.geometry);
			const mats: THREE.Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
			for (const m of mats) {
				materials.add(m);
				collectMaterialTextures(m, envTex, textures);
			}
		});

		for (const tex of textures) tex.dispose();
		for (const mat of materials) mat.dispose();
		for (const geo of geometries) geo.dispose();
	}

	public disposeAll(): void {
		if (this.disposed) return;
		this.disposed = true;
		for (const rig of this.cache.values()) {
			this.disposeObject(rig.root);
		}
		this.cache.clear();
		this.inFlight.clear();
		this.lruOrder = [];
		if (this.envScene && this.envRT && this.envScene.environment === this.envRT.texture) {
			this.envScene.environment = null;
		}
		this.envScene = null;
		this.envRT?.dispose();
		this.envRT = null;
		this.dracoLoader.dispose();
	}
}
