import * as THREE from 'three';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import {
	BASE_PEDESTAL_HEIGHT,
	BASE_SLAB_SIZE,
	MAX_DEBRIS,
	SLAB_THICKNESS
} from '#lib/games/stack-tower/game/constants.js';
import { getStackPalette } from '#lib/games/stack-tower/game/palettes.js';
import type { StackTowerSimulation } from '#lib/games/stack-tower/game/simulation.js';
import type { StackPaletteId } from '#lib/games/stack-tower/game/types.js';

const MAX_TOWER_INSTANCES = 512;
const BASE_FRUSTUM_HEIGHT = 11.5;

interface HaloPulse {
	mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
	age: number;
	active: boolean;
}

export interface StackSceneOptions {
	readonly onContextLost?: () => void;
	readonly onContextRestored?: () => void;
}

/**
 * Lightweight Vanilla Three.js isometric renderer for Stack Tower 3D.
 * Uses 1 shared BoxGeometry + InstancedMesh for the tower (1 draw call),
 * pre-allocated debris meshes, shader warm-up, DPR cap, and strict disposal.
 */
export class StackTowerScene {
	public readonly canvas: HTMLCanvasElement;
	private readonly wrap: HTMLElement;
	private readonly options: StackSceneOptions;

	private renderer: THREE.WebGLRenderer | null = null;
	private scene: THREE.Scene | null = null;
	private camera: THREE.OrthographicCamera | null = null;
	private hemiLight: THREE.HemisphereLight | null = null;
	private dirLight: THREE.DirectionalLight | null = null;

	private unitBoxGeo: THREE.BoxGeometry | null = null;
	private haloGeo: THREE.RingGeometry | null = null;
	private bestGeo: THREE.EdgesGeometry | null = null;

	private towerMat: THREE.MeshLambertMaterial | null = null;
	private pedestalMat: THREE.MeshLambertMaterial | null = null;
	private movingMat: THREE.MeshLambertMaterial | null = null;
	private bestMat: THREE.LineBasicMaterial | null = null;

	private towerInstanced: THREE.InstancedMesh | null = null;
	private pedestalMesh: THREE.Mesh | null = null;
	private movingMesh: THREE.Mesh | null = null;
	private bestMarker: THREE.LineSegments | null = null;
	private readonly debrisMeshes: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>[] = [];
	private readonly halos: HaloPulse[] = [];

	private readonly scratchMatrix = new THREE.Matrix4();
	private readonly scratchPos = new THREE.Vector3();
	private readonly scratchScale = new THREE.Vector3();
	private readonly scratchQuat = new THREE.Quaternion();
	private readonly scratchColor = new THREE.Color();

	private camY = 1.6;
	private zoom = 1.0;
	private shakeTime = 0;
	private shakeAmp = 0;
	private dropPunch = 0;
	private lastStackCount = -1;
	private lastPaletteId: StackPaletteId = 'dawn';
	private isNight = true;
	private cssWidth = 800;
	private cssHeight = 600;
	private contextLost = false;
	private disposed = false;

	private readonly handleContextLost = (e: Event): void => {
		e.preventDefault();
		this.contextLost = true;
		this.options.onContextLost?.();
	};

	private readonly handleContextRestored = (): void => {
		this.contextLost = false;
		this.options.onContextRestored?.();
	};

	constructor(wrap: HTMLElement, options: StackSceneOptions = {}) {
		this.wrap = wrap;
		this.options = options;
		this.canvas = document.createElement('canvas');
		this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
		this.wrap.appendChild(this.canvas);
	}

	public init(): boolean {
		if (this.disposed) return false;
		const dpr = getCappedDevicePixelRatio();
		const isMobile =
			typeof window !== 'undefined' &&
			(window.matchMedia?.('(pointer: coarse)').matches ||
				Math.min(window.innerWidth, window.innerHeight) <= 600);

		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({
				canvas: this.canvas,
				antialias: dpr < 1.75,
				alpha: true,
				powerPreference: 'high-performance'
			});
		} catch {
			return false;
		}
		this.renderer = renderer;
		renderer.setPixelRatio(dpr);
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.shadowMap.enabled = !isMobile;
		renderer.shadowMap.type = THREE.PCFSoftShadowMap;

		const scene = new THREE.Scene();
		this.scene = scene;

		const w = Math.max(1, this.wrap.clientWidth || 800);
		const h = Math.max(1, this.wrap.clientHeight || 600);
		this.cssWidth = w;
		this.cssHeight = h;

		const aspect = w / h;
		const halfH = BASE_FRUSTUM_HEIGHT * 0.5;
		const camera = new THREE.OrthographicCamera(
			-halfH * aspect,
			halfH * aspect,
			halfH,
			-halfH,
			-40,
			80
		);
		camera.position.set(11, 11.2, 11);
		camera.lookAt(0, this.camY, 0);
		this.camera = camera;

		const hemi = new THREE.HemisphereLight(0xf8f8f5, 0x3b3d4a, 1.05);
		const dir = new THREE.DirectionalLight(0xffffff, 1.15);
		dir.position.set(9, 18, 12);
		if (!isMobile) {
			dir.castShadow = true;
			dir.shadow.mapSize.set(1024, 1024);
			dir.shadow.camera.near = 2;
			dir.shadow.camera.far = 42;
			dir.shadow.camera.left = -8;
			dir.shadow.camera.right = 8;
			dir.shadow.camera.top = 12;
			dir.shadow.camera.bottom = -8;
			dir.shadow.bias = -0.0005;
		}
		scene.add(hemi, dir);
		this.hemiLight = hemi;
		this.dirLight = dir;

		const boxGeo = new THREE.BoxGeometry(1, 1, 1);
		this.unitBoxGeo = boxGeo;

		const towerMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
		const towerInstanced = new THREE.InstancedMesh(boxGeo, towerMat, MAX_TOWER_INSTANCES);
		towerInstanced.count = 0;
		towerInstanced.receiveShadow = !isMobile;
		towerInstanced.castShadow = !isMobile;
		towerInstanced.frustumCulled = false;
		scene.add(towerInstanced);
		this.towerMat = towerMat;
		this.towerInstanced = towerInstanced;

		const pedMat = new THREE.MeshLambertMaterial({ color: 0x3d556e });
		const pedMesh = new THREE.Mesh(boxGeo, pedMat);
		pedMesh.scale.set(BASE_SLAB_SIZE, BASE_PEDESTAL_HEIGHT, BASE_SLAB_SIZE);
		pedMesh.position.set(0, -BASE_PEDESTAL_HEIGHT * 0.5 - SLAB_THICKNESS * 0.5, 0);
		pedMesh.receiveShadow = !isMobile;
		scene.add(pedMesh);
		this.pedestalMat = pedMat;
		this.pedestalMesh = pedMesh;

		const movingMat = new THREE.MeshLambertMaterial({ color: 0x567085 });
		const movingMesh = new THREE.Mesh(boxGeo, movingMat);
		movingMesh.castShadow = !isMobile;
		scene.add(movingMesh);
		this.movingMat = movingMat;
		this.movingMesh = movingMesh;

		for (let i = 0; i < MAX_DEBRIS; i += 1) {
			const mat = new THREE.MeshLambertMaterial({
				color: 0xffffff,
				transparent: true,
				opacity: 1
			});
			const mesh = new THREE.Mesh(boxGeo, mat);
			mesh.visible = false;
			scene.add(mesh);
			this.debrisMeshes.push(mesh);
		}

		const haloGeo = new THREE.RingGeometry(0.46, 0.54, 4);
		haloGeo.rotateZ(Math.PI * 0.25);
		haloGeo.rotateX(-Math.PI * 0.5);
		this.haloGeo = haloGeo;
		for (let i = 0; i < 3; i += 1) {
			const mat = new THREE.MeshBasicMaterial({
				color: 0xffffff,
				transparent: true,
				opacity: 0,
				depthWrite: false,
				side: THREE.DoubleSide
			});
			const mesh = new THREE.Mesh(haloGeo, mat);
			mesh.visible = false;
			scene.add(mesh);
			this.halos.push({ mesh, age: 0, active: false });
		}

		const markerBox = new THREE.BoxGeometry(BASE_SLAB_SIZE + 0.35, 0.04, BASE_SLAB_SIZE + 0.35);
		const bestGeo = new THREE.EdgesGeometry(markerBox);
		markerBox.dispose();
		const bestMat = new THREE.LineBasicMaterial({
			color: 0xe2c275,
			transparent: true,
			opacity: 0.65
		});
		const bestMarker = new THREE.LineSegments(bestGeo, bestMat);
		bestMarker.visible = false;
		scene.add(bestMarker);
		this.bestGeo = bestGeo;
		this.bestMat = bestMat;
		this.bestMarker = bestMarker;

		this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
		this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

		this.resize(w, h);
		this.syncThemeBackground('dawn', this.isNight);
		renderer.compile(scene, camera);
		return true;
	}

	public setTheme(paletteId: StackPaletteId, isNight: boolean): void {
		this.lastPaletteId = paletteId;
		this.isNight = isNight;
		this.syncThemeBackground(paletteId, isNight);
		if (this.hemiLight && this.dirLight) {
			this.hemiLight.intensity = isNight ? 1.0 : 1.18;
			this.dirLight.intensity = isNight ? 1.15 : 0.95;
		}
		this.lastStackCount = -1;
	}

	private syncThemeBackground(paletteId: StackPaletteId, isNight: boolean): void {
		const mood = getStackPalette(paletteId);
		const top = isNight ? mood.skyTopNight : mood.skyTopDay;
		const bottom = isNight ? mood.skyBottomNight : mood.skyBottomDay;
		this.wrap.style.background = `linear-gradient(180deg, ${top} 0%, ${bottom} 100%)`;
	}

	public resize(width: number, height: number): void {
		if (this.disposed || !this.renderer || !this.camera) return;
		this.cssWidth = Math.max(1, width);
		this.cssHeight = Math.max(1, height);
		this.renderer.setPixelRatio(getCappedDevicePixelRatio());
		this.renderer.setSize(this.cssWidth, this.cssHeight, false);
		this.updateCameraProjection();
	}

	private updateCameraProjection(): void {
		if (!this.camera) return;
		const aspect = this.cssWidth / this.cssHeight;
		const halfH = BASE_FRUSTUM_HEIGHT * this.zoom * 0.5;
		this.camera.left = -halfH * aspect;
		this.camera.right = halfH * aspect;
		this.camera.top = halfH;
		this.camera.bottom = -halfH;
		this.camera.updateProjectionMatrix();
	}

	public triggerPerfectHalo(
		x: number,
		level: number,
		z: number,
		w: number,
		d: number,
		combo: number
	): void {
		for (let i = 0; i < this.halos.length; i += 1) {
			const h = this.halos[i];
			if (!h.active) {
				h.active = true;
				h.age = 0;
				h.mesh.visible = true;
				h.mesh.position.set(x, (level + 0.5) * SLAB_THICKNESS + 0.02, z);
				h.mesh.scale.set(w * 1.4, 1, d * 1.4);
				h.mesh.material.color.setHex(combo >= 8 ? 0xf6d58e : 0xffffff);
				h.mesh.material.opacity = 0.85;
				break;
			}
		}
		this.dropPunch = 0.08;
	}

	public triggerShake(amp: number, durationSec = 0.16): void {
		this.shakeAmp = Math.max(this.shakeAmp, amp);
		this.shakeTime = Math.max(this.shakeTime, durationSec);
	}

	public resetCamera(sim: StackTowerSimulation): void {
		this.camY = 1.6;
		this.zoom = 1.0;
		this.shakeTime = 0;
		this.shakeAmp = 0;
		this.dropPunch = 0;
		this.lastStackCount = -1;
		for (let i = 0; i < this.halos.length; i += 1) {
			this.halos[i].active = false;
			this.halos[i].mesh.visible = false;
		}
		this.setTheme(sim.paletteId, this.isNight);
	}

	public render(sim: StackTowerSimulation, dt: number, shakeEnabled: boolean): void {
		if (this.disposed || this.contextLost || !this.renderer || !this.scene || !this.camera) return;

		if (sim.paletteId !== this.lastPaletteId) {
			this.setTheme(sim.paletteId, this.isNight);
		}

		// Sync placed tower InstancedMesh only when count or theme changes.
		if (this.towerInstanced && sim.stack.length !== this.lastStackCount) {
			this.lastStackCount = sim.stack.length;
			const count = Math.min(sim.stack.length, MAX_TOWER_INSTANCES);
			this.towerInstanced.count = count;
			for (let i = 0; i < count; i += 1) {
				const s = sim.stack[i];
				this.scratchPos.set(s.x, s.level * SLAB_THICKNESS, s.z);
				this.scratchScale.set(s.w, SLAB_THICKNESS, s.d);
				this.scratchMatrix.compose(this.scratchPos, this.scratchQuat.identity(), this.scratchScale);
				this.towerInstanced.setMatrixAt(i, this.scratchMatrix);
				this.scratchColor.setHex(s.colorHex);
				this.towerInstanced.setColorAt(i, this.scratchColor);
			}
			this.towerInstanced.instanceMatrix.needsUpdate = true;
			if (this.towerInstanced.instanceColor) this.towerInstanced.instanceColor.needsUpdate = true;

			if (this.pedestalMat && sim.stack.length > 0) {
				this.pedestalMat.color.setHex(sim.stack[0].colorHex).multiplyScalar(0.84);
			}
		}

		// Moving active slab
		if (this.movingMesh && this.movingMat) {
			this.movingMesh.visible = sim.phase !== 'game_over';
			if (this.movingMesh.visible) {
				const c = sim.current;
				this.movingMesh.position.set(c.x, c.level * SLAB_THICKNESS, c.z);
				this.movingMesh.scale.set(c.w, SLAB_THICKNESS, c.d);
				this.movingMat.color.setHex(c.colorHex);
			}
		}

		// Best height target line
		if (this.bestMarker) {
			this.bestMarker.visible = sim.bestTargetHeight > 0 && sim.phase !== 'title';
			if (this.bestMarker.visible) {
				this.bestMarker.position.y = (sim.bestTargetHeight + 0.5) * SLAB_THICKNESS;
			}
		}

		// Pooled debris
		for (let i = 0; i < MAX_DEBRIS; i += 1) {
			const d = sim.debrisPool[i];
			const mesh = this.debrisMeshes[i];
			mesh.visible = d.active;
			if (!d.active) continue;
			mesh.position.set(d.x, d.y, d.z);
			mesh.scale.set(d.w, SLAB_THICKNESS, d.d);
			mesh.rotation.set(d.rx, d.ry, d.rz);
			mesh.material.color.setHex(d.colorHex);
			mesh.material.opacity = Math.max(0, d.alpha);
		}

		// Perfect drop halos
		for (let i = 0; i < this.halos.length; i += 1) {
			const h = this.halos[i];
			if (!h.active) continue;
			h.age += dt;
			const p = h.age / 0.42;
			if (p >= 1) {
				h.active = false;
				h.mesh.visible = false;
				continue;
			}
			const expand = 1 + p * 0.42;
			const top = sim.stack[sim.stack.length - 1];
			h.mesh.scale.set(top.w * 1.4 * expand, 1, top.d * 1.4 * expand);
			h.mesh.material.opacity = (1 - p) * 0.78;
		}

		// Frame-rate independent smooth camera tracking + Game Over reveal zoom-out
		const isReveal = sim.phase === 'game_over' && sim.height >= 4;
		const targetCamY = isReveal
			? sim.height * SLAB_THICKNESS * 0.52
			: Math.max(1.6, sim.height * SLAB_THICKNESS + 0.9);
		const targetZoom = isReveal ? Math.min(2.6, Math.max(1.15, 0.9 + sim.height * 0.045)) : 1.0;

		const kCam = 1 - Math.exp(-5.2 * dt);
		const kZoom = 1 - Math.exp(-3.4 * dt);
		this.camY += (targetCamY - this.camY) * kCam;
		if (Math.abs(targetZoom - this.zoom) > 0.002) {
			this.zoom += (targetZoom - this.zoom) * kZoom;
			this.updateCameraProjection();
		}

		let sx = 0;
		let sy = 0;
		if (this.shakeTime > 0) {
			this.shakeTime = Math.max(0, this.shakeTime - dt);
			if (shakeEnabled) {
				const falloff = this.shakeTime * 6.0;
				const amp = Math.min(this.shakeAmp, this.shakeAmp * falloff);
				sx = Math.sin(this.shakeTime * 72) * amp;
				sy = Math.cos(this.shakeTime * 89) * amp * 0.6;
			}
			if (this.shakeTime === 0) this.shakeAmp = 0;
		}
		if (this.dropPunch > 0) {
			this.dropPunch = Math.max(0, this.dropPunch - dt * 0.45);
		}

		this.camera.position.set(11 + sx, this.camY + 9.8 + sy - this.dropPunch, 11);
		this.camera.lookAt(sx * 0.4, this.camY - this.dropPunch, 0);

		this.renderer.render(this.scene, this.camera);
	}

	public getDrawCallMetrics(): { drawCalls: number; geometries: number; textures: number } {
		const info = this.renderer?.info;
		return {
			drawCalls: info?.render.calls ?? 0,
			geometries: info?.memory.geometries ?? 0,
			textures: info?.memory.textures ?? 0
		};
	}

	public dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
		this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);

		for (let i = 0; i < this.debrisMeshes.length; i += 1) {
			this.debrisMeshes[i].material.dispose();
		}
		this.debrisMeshes.length = 0;
		for (let i = 0; i < this.halos.length; i += 1) {
			this.halos[i].mesh.material.dispose();
		}
		this.halos.length = 0;

		this.towerInstanced?.dispose();
		this.towerInstanced = null;
		this.towerMat?.dispose();
		this.towerMat = null;
		this.pedestalMat?.dispose();
		this.pedestalMat = null;
		this.movingMat?.dispose();
		this.movingMat = null;
		this.bestMat?.dispose();
		this.bestMat = null;
		this.unitBoxGeo?.dispose();
		this.unitBoxGeo = null;
		this.haloGeo?.dispose();
		this.haloGeo = null;
		this.bestGeo?.dispose();
		this.bestGeo = null;

		if (this.dirLight?.shadow.map) {
			this.dirLight.shadow.map.dispose();
		}
		this.scene?.clear();
		this.scene = null;
		this.camera = null;
		this.hemiLight = null;
		this.dirLight = null;
		this.pedestalMesh = null;
		this.movingMesh = null;
		this.bestMarker = null;

		this.renderer?.dispose();
		this.renderer = null;
		this.canvas.remove();
	}
}
