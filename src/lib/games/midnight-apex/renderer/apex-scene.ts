import * as THREE from 'three';
import { getCarById, getLiveryById } from '#lib/games/midnight-apex/game/cars.js';
import {
	computeCurveOffset,
	computeCurveYaw,
	LANE_XS,
	MAX_COP_POOL,
	MAX_TRAFFIC_POOL,
	SEG_COUNT,
	SEG_LEN,
	TRAFFIC_PALETTE,
	WORLD_SPEED_SCALE
} from '#lib/games/midnight-apex/game/constants.js';
import { getDistrictByIndex } from '#lib/games/midnight-apex/game/levels.js';
import type {
	AvailableCarsManifest,
	CameraMode,
	CopKind,
	LiveryId,
	MidnightApexSim,
	TrafficKind
} from '#lib/games/midnight-apex/game/types.js';
import {
	type LoadedCarRig,
	RealCarLoader,
	resolveCarModelsBasePath
} from '#lib/games/midnight-apex/renderer/real-car-loader.js';
import { getCappedDevicePixelRatio } from '#lib/platform/display/canvas-viewport.js';
import type { GameRenderMetrics } from '#lib/platform/engine/types.js';
import { DECAL_APEX_WINGS_SVG } from '#lib/games/midnight-apex/renderer/assets/svg-assets.js';
import {
	type BossRig,
	buildBossRig,
	buildChopperRig,
	buildCopRig,
	buildPlayerCarRig,
	buildTrafficRig,
	type ChopperRig,
	type CopRig,
	createResourceBag,
	disposeResourceBag,
	type PlayerCarRig,
	type ResourceBag,
	type TrafficRig,
	trackTex
} from '#lib/games/midnight-apex/renderer/car-factory.js';
import {
	applyDistrictBiome,
	buildWorldVisuals,
	MAX_SPARK_INSTANCES,
	MAX_SPEEDLINE_INSTANCES,
	MAX_WEATHER_INSTANCES,
	type WorldVisuals
} from '#lib/games/midnight-apex/renderer/world-factory.js';

const PICKUP_COLORS: Readonly<Record<string, number>> = {
	nitro: 0x38bdf8,
	repair: 0x34d399,
	cash: 0xfbbf24,
	emp: 0xc084fc,
	shield: 0x67e8f9,
	frenzy: 0xf472b6
};

export class ApexScene {
	private readonly canvas: HTMLCanvasElement;
	private readonly renderer: THREE.WebGLRenderer;
	private readonly scene: THREE.Scene;
	private readonly camera: THREE.PerspectiveCamera;
	private readonly worldBag: ResourceBag = createResourceBag();
	private playerBag: ResourceBag = createResourceBag();
	private readonly world: WorldVisuals;
	private readonly headlightPoint: THREE.PointLight;
	private readonly copLightPoint: THREE.PointLight;
	private readonly empRing: THREE.Mesh;
	private readonly empRingMat: THREE.MeshBasicMaterial;
	private readonly turntableRing: THREE.Mesh;
	private readonly turntableMat: THREE.MeshBasicMaterial;
	private readonly trafficRigs: { rig: TrafficRig; kind: TrafficKind }[] = [];
	private readonly copRigs: { rig: CopRig; kind: CopKind }[] = [];
	private readonly carLoader: RealCarLoader;
	private readonly manifestAbort = new AbortController();
	private readonly onManifestLoaded?: (manifest: AvailableCarsManifest) => void;
	private activeRealPlayerRig: LoadedCarRig | null = null;
	private readonly copRealOverlays = new Map<number, { wrapper: THREE.Group; rig: LoadedCarRig }>();
	private playerSwapSeq = 0;
	private readonly bossRig: BossRig;
	private readonly chopperRig: ChopperRig;
	private playerRig: PlayerCarRig | null = null;
	private hoodDecalTex: THREE.Texture | null = null;
	private activeCarId = '';
	private activeLiveryId: LiveryId = 'default';
	private activeStageIndex = -1;
	private contextLost = false;
	private disposed = false;

	private readonly dummy = new THREE.Object3D();
	private readonly colorScratch = new THREE.Color();
	private camMode: CameraMode = 0;
	private showroomPreset: 'hero' | 'front' | 'side' | 'rear' | 'top' = 'hero';
	private orbitYaw = 0;
	private orbitPitch = 0;
	private smoothCamX = 0;
	private smoothCamY = 3.35;
	private smoothCamZ = 8.2;
	private smoothFov = 58;
	private rngSpark = 2468;

	private readonly onContextLost = (e: Event): void => {
		e.preventDefault();
		this.contextLost = true;
	};
	private readonly onContextRestored = (): void => {
		this.contextLost = false;
		this.renderer.compile(this.scene, this.camera);
	};

	constructor(
		canvas: HTMLCanvasElement,
		onManifestLoaded?: (manifest: AvailableCarsManifest) => void
	) {
		this.canvas = canvas;
		this.onManifestLoaded = onManifestLoaded;
		this.renderer = new THREE.WebGLRenderer({
			canvas,
			antialias: true,
			powerPreference: 'high-performance'
		});
		this.renderer.setPixelRatio(getCappedDevicePixelRatio());
		this.canvas.addEventListener('webglcontextlost', this.onContextLost);
		this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);

		this.scene = new THREE.Scene();
		this.scene.background = new THREE.Color(0x050817);
		this.scene.fog = new THREE.FogExp2(0x071129, 0.0062);

		this.carLoader = new RealCarLoader({
			maxCachedCars: 4,
			basePath: resolveCarModelsBasePath(import.meta.env.VITE_CAR_MODELS_URL)
		});
		this.carLoader.setupEnvironment(this.renderer, this.scene);

		this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.2, 420);
		this.scene.add(new THREE.HemisphereLight(0x38bdf8, 0x1e1b4b, 0.95));
		const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.15);
		keyLight.position.set(18, 42, 24);
		this.scene.add(keyLight);

		this.headlightPoint = new THREE.PointLight(0x38bdf8, 2.4, 28);
		this.scene.add(this.headlightPoint);
		this.copLightPoint = new THREE.PointLight(0xff2244, 0, 24);
		this.scene.add(this.copLightPoint);

		this.world = buildWorldVisuals(this.scene, this.worldBag);

		// EMP shockwave ring
		this.empRingMat = new THREE.MeshBasicMaterial({
			color: 0xc084fc,
			transparent: true,
			opacity: 0,
			side: THREE.DoubleSide,
			depthWrite: false
		});
		const ringGeo = new THREE.RingGeometry(1.4, 2.1, 32);
		ringGeo.rotateX(-Math.PI * 0.5);
		this.empRing = new THREE.Mesh(ringGeo, this.empRingMat);
		this.empRing.position.y = 0.25;
		this.empRing.visible = false;
		this.worldBag.geometries.push(ringGeo);
		this.worldBag.materials.push(this.empRingMat);
		this.scene.add(this.empRing);

		// Animated Showroom neon turntable halo ring (hidden while racing)
		this.turntableMat = new THREE.MeshBasicMaterial({
			color: 0x22d3ee,
			transparent: true,
			opacity: 0.48,
			side: THREE.DoubleSide,
			depthWrite: false
		});
		const ttGeo = new THREE.RingGeometry(3.2, 3.42, 64);
		ttGeo.rotateX(-Math.PI * 0.5);
		this.turntableRing = new THREE.Mesh(ttGeo, this.turntableMat);
		this.turntableRing.position.y = 0.04;
		this.worldBag.geometries.push(ttGeo);
		this.worldBag.materials.push(this.turntableMat);
		this.scene.add(this.turntableRing);

		// Pre-allocate traffic rigs (coupe, suv, hauler cycling)
		for (let i = 0; i < MAX_TRAFFIC_POOL; i += 1) {
			const kind: TrafficKind = i % 5 === 0 ? 'hauler' : i % 3 === 0 ? 'suv' : 'coupe';
			const rig = buildTrafficRig(kind, TRAFFIC_PALETTE[i % TRAFFIC_PALETTE.length], this.worldBag);
			rig.root.visible = false;
			this.scene.add(rig.root);
			this.trafficRigs.push({ rig, kind });
		}

		// Pre-allocate cop rigs
		for (let i = 0; i < MAX_COP_POOL; i += 1) {
			const kind: CopKind = i === 0 ? 'cruiser' : i === 1 ? 'swat' : 'blackops';
			const rig = buildCopRig(kind, this.worldBag);
			rig.root.visible = false;
			this.scene.add(rig.root);
			this.copRigs.push({ rig, kind });
		}

		this.bossRig = buildBossRig(this.worldBag);
		this.bossRig.root.visible = false;
		this.scene.add(this.bossRig.root);

		this.chopperRig = buildChopperRig(this.worldBag);
		this.scene.add(this.chopperRig.root);

		this.setPlayerCar('nissan_gtr_r35', 'default');
		this.setDistrict(0);
		this.loadHoodDecalAsync();
		void this.loadManifestAndUpgrade();
		this.renderer.compile(this.scene, this.camera);
	}

	private computePinnedIds(): Set<string> {
		const pins = new Set<string>([this.activeCarId]);
		if (this.carLoader.getPoliceModelRef('cop_charger')) pins.add('cop_charger');
		if (this.carLoader.getPoliceModelRef('cop_diablo')) pins.add('cop_diablo');
		return pins;
	}

	private async loadManifestAndUpgrade(): Promise<void> {
		const manifest = await this.carLoader.loadManifest(this.manifestAbort.signal);
		if (this.disposed) return;
		this.onManifestLoaded?.(manifest);
		if (manifest.cars.length > 0) {
			this.trySwapRealPlayerCar(this.activeCarId, this.activeLiveryId);
		}
		if (manifest.police.length > 0) {
			void this.tryUpgradeCopRigs();
		}
	}

	private async tryUpgradeCopRigs(): Promise<void> {
		const charger = this.carLoader.getPoliceModelRef('cop_charger');
		const diablo = this.carLoader.getPoliceModelRef('cop_diablo');
		for (let i = 0; i < this.copRigs.length; i += 1) {
			const slot = this.copRigs[i];
			const ref = slot.kind === 'blackops' ? (diablo ?? charger) : (charger ?? diablo);
			if (!ref) continue;
			try {
				const loaded = await this.carLoader.loadModel(ref, this.computePinnedIds());
				if (this.disposed) return;
				const wrapper = new THREE.Group();
				const clone = loaded.root.clone(true);
				wrapper.add(clone);
				// Re-attach procedural flashing red/blue lightbars cleanly atop the GLB roof height.
				const barY = Math.max(1.42, loaded.bounds.y + 0.08);
				slot.rig.redBar.position.set(-0.38, barY, 0.05);
				slot.rig.blueBar.position.set(0.38, barY, 0.05);
				slot.rig.root.clear();
				slot.rig.root.add(wrapper, slot.rig.redBar, slot.rig.blueBar);
				this.copRealOverlays.set(i, { wrapper, rig: loaded });
			} catch {
				// Keep procedural cop rig seamlessly if GLB fails to decode.
			}
		}
	}

	private trySwapRealPlayerCar(carId: string, liveryId: LiveryId): void {
		const modelRef = this.carLoader.getCarModelRef(carId);
		if (!modelRef) return;
		const seq = this.playerSwapSeq;
		const livery = getLiveryById(liveryId);
		const car = getCarById(carId);
		void this.carLoader
			.loadModel(modelRef, this.computePinnedIds(), livery.bodyOverride, car.mesh3D.bodyHex)
			.then((loaded) => {
				if (this.disposed || seq !== this.playerSwapSeq) return;
				if (this.activeRealPlayerRig && this.activeRealPlayerRig !== loaded) {
					this.scene.remove(this.activeRealPlayerRig.root);
				}
				this.activeRealPlayerRig = loaded;
				if (this.playerRig) this.playerRig.root.visible = false;
				this.scene.add(loaded.root);
				this.carLoader.pruneUnpinned(this.computePinnedIds());
			})
			.catch(() => {
				// Keep procedural fallback rig visible with zero crash on load/decode failure.
			});
	}

	private nextSparkRand(): number {
		this.rngSpark = (Math.imul(this.rngSpark, 1664525) + 1013904223) >>> 0;
		return this.rngSpark / 4294967296;
	}

	private loadHoodDecalAsync(): void {
		const img = new Image();
		img.onload = () => {
			if (this.disposed) return;
			const off = document.createElement('canvas');
			off.width = 256;
			off.height = 128;
			const ctx = off.getContext('2d');
			if (!ctx) return;
			ctx.drawImage(img, 0, 0, 256, 128);
			const tex = trackTex(this.worldBag, new THREE.CanvasTexture(off));
			tex.needsUpdate = true;
			this.hoodDecalTex = tex;
			this.setPlayerCar(this.activeCarId, this.activeLiveryId, true);
		};
		img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(DECAL_APEX_WINGS_SVG)}`;
	}

	public setPlayerCar(carId: string, liveryId: LiveryId, force = false): void {
		const car = getCarById(carId);
		const livery = getLiveryById(liveryId);
		if (
			!force &&
			this.activeCarId === car.id &&
			this.activeLiveryId !== liveryId &&
			this.activeRealPlayerRig
		) {
			this.activeLiveryId = liveryId;
			this.carLoader.applyPaintOverride(this.activeRealPlayerRig, livery.bodyOverride);
			return;
		}
		if (!force && this.activeCarId === car.id && this.activeLiveryId === liveryId) return;

		this.playerSwapSeq += 1;
		if (this.activeRealPlayerRig) {
			this.scene.remove(this.activeRealPlayerRig.root);
			this.activeRealPlayerRig = null;
		}
		if (this.playerRig) {
			this.scene.remove(this.playerRig.root);
			disposeResourceBag(this.playerBag);
			this.playerBag = createResourceBag();
		}
		this.activeCarId = car.id;
		this.activeLiveryId = liveryId;
		const rig = buildPlayerCarRig(car, livery, this.playerBag, this.hoodDecalTex);
		this.playerRig = rig;
		this.scene.add(rig.root);
		this.trySwapRealPlayerCar(car.id, liveryId);
	}

	public setDistrict(stageIndex: number): void {
		if (this.activeStageIndex === stageIndex) return;
		this.activeStageIndex = stageIndex;
		applyDistrictBiome(this.scene, this.world, getDistrictByIndex(stageIndex));
	}

	public setCameraMode(mode: CameraMode): void {
		this.camMode = mode;
		this.orbitYaw = 0;
		this.orbitPitch = 0;
	}

	public setShowroomPreset(preset: 'hero' | 'front' | 'side' | 'rear' | 'top'): void {
		this.showroomPreset = preset;
		this.orbitYaw = 0;
		this.orbitPitch = 0;
	}

	public adjustOrbit(dx: number, dy: number): void {
		this.orbitYaw = Math.max(-1.6, Math.min(1.6, this.orbitYaw - dx * 0.0065));
		this.orbitPitch = Math.max(-0.45, Math.min(1.1, this.orbitPitch + dy * 0.005));
	}

	public resetOrbit(): void {
		this.orbitYaw = 0;
		this.orbitPitch = 0;
	}

	public resize(width: number, height: number): void {
		if (this.disposed) return;
		const w = Math.max(240, Math.floor(width));
		const h = Math.max(240, Math.floor(height));
		this.renderer.setPixelRatio(getCappedDevicePixelRatio());
		this.renderer.setSize(w, h, false);
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
	}

	public spawnSparks(x: number, y: number, z: number, count: number, colorHex: number): void {
		let spawned = 0;
		for (let i = 0; i < this.world.sparks.length; i += 1) {
			const sp = this.world.sparks[i];
			if (sp.active) continue;
			sp.active = true;
			sp.x = x;
			sp.y = y;
			sp.z = z;
			sp.vx = (this.nextSparkRand() - 0.5) * 26;
			sp.vy = 4 + this.nextSparkRand() * 14;
			sp.vz = (this.nextSparkRand() - 0.5) * 22 + 12;
			sp.life = 0.35 + this.nextSparkRand() * 0.4;
			sp.colorHex = colorHex;
			spawned += 1;
			if (spawned >= count) break;
		}
	}

	private scrollEnvironment(sim: MidnightApexSim, moveZ: number): void {
		const totalSpan = SEG_COUNT * SEG_LEN;
		let dashIdx = 0;
		for (let i = 0; i < this.world.roadSegments.length; i += 1) {
			const seg = this.world.roadSegments[i];
			seg.z += moveZ;
			if (seg.z > 34) seg.z -= totalSpan;
			const ox = computeCurveOffset(sim.curve, seg.z);
			const ry = computeCurveYaw(sim.curve, seg.z);
			seg.group.position.set(ox, 0, seg.z);
			seg.group.rotation.y = ry;
			for (let d = -1; d <= 1; d += 1) {
				this.dummy.position.set(ox + d * 4.8, 0.02, seg.z);
				this.dummy.rotation.set(0, ry, 0);
				this.dummy.scale.set(1, 1, 1);
				this.dummy.updateMatrix();
				this.world.dashMesh.setMatrixAt(dashIdx, this.dummy.matrix);
				dashIdx += 1;
			}
		}
		this.world.dashMesh.instanceMatrix.needsUpdate = true;

		for (let i = 0; i < this.world.gantries.length; i += 1) {
			const g = this.world.gantries[i];
			g.z += moveZ;
			if (g.z > 24) g.z -= 340;
			g.group.position.set(computeCurveOffset(sim.curve, g.z), 0, g.z);
			g.group.rotation.y = computeCurveYaw(sim.curve, g.z);
		}
		for (let i = 0; i < this.world.buildings.length; i += 1) {
			const b = this.world.buildings[i];
			b.z += moveZ;
			if (b.z > 32) b.z -= 342;
			b.group.position.set(b.roadX + computeCurveOffset(sim.curve, b.z), 0, b.z);
		}
	}

	private syncDynamicPools(sim: MidnightApexSim, dt: number, worldSpeed: number): void {
		for (let i = 0; i < sim.traffic.length; i += 1) {
			const t = sim.traffic[i];
			const slot = this.trafficRigs[i];
			if (!slot) continue;
			slot.rig.root.visible = t.active;
			if (!t.active) continue;
			const ox = t.wrecked ? 0 : computeCurveOffset(sim.curve, t.z);
			slot.rig.root.position.set(t.roadX + ox, t.y, t.z);
			if (t.wrecked) {
				slot.rig.root.rotation.x += t.rx * dt;
				slot.rig.root.rotation.y += t.ry * dt;
			} else {
				slot.rig.root.rotation.set(0, computeCurveYaw(sim.curve, t.z), 0);
			}
			if (slot.rig.signalLeft && slot.rig.signalRight) {
				const blink = Math.floor(sim.sirenClock * 8) % 2 === 0;
				slot.rig.signalLeft.visible = blink && t.laneSignalDir < 0;
				slot.rig.signalRight.visible = blink && t.laneSignalDir > 0;
			}
		}

		let nearestCopDist = 999;
		const flashRed = Math.floor(sim.sirenClock * 14) % 2 === 0;
		for (let i = 0; i < sim.cops.length; i += 1) {
			const c = sim.cops[i];
			const slot = this.copRigs[i];
			if (!slot) continue;
			slot.rig.root.visible = c.active;
			if (!c.active) continue;
			slot.rig.redMat.color.setHex(flashRed ? 0xff1133 : 0x33050d);
			slot.rig.blueMat.color.setHex(flashRed ? 0x051533 : 0x2299ff);
			const ox = c.wrecked ? 0 : computeCurveOffset(sim.curve, c.z);
			slot.rig.root.position.set(c.roadX + ox, c.y, c.z);
			if (c.wrecked) {
				slot.rig.root.rotation.y += c.ry * dt;
				slot.rig.root.rotation.z += c.rz * dt;
			} else {
				slot.rig.root.rotation.set(0, computeCurveYaw(sim.curve, c.z), 0);
				const dist = Math.hypot(c.roadX - sim.roadX, c.z);
				if (dist < nearestCopDist) {
					nearestCopDist = dist;
					this.copLightPoint.position.set(c.roadX + ox, 2.5, c.z);
					this.copLightPoint.color.setHex(flashRed ? 0xff1133 : 0x2288ff);
					this.copLightPoint.intensity = 3.2;
				}
			}
			const copOverlay = this.copRealOverlays.get(i);
			if (copOverlay && !c.wrecked) {
				this.carLoader.animateRig(copOverlay.rig, worldSpeed, -c.vx * 0.015, false, dt);
			}
		}
		if (nearestCopDist > 28) this.copLightPoint.intensity = 0;

		for (let i = 0; i < sim.roadblocks.length; i += 1) {
			const rb = sim.roadblocks[i];
			const vis = this.world.roadblocks[i];
			vis.group.visible = rb.active;
			if (!rb.active) continue;
			const blockLane = rb.gapLane === 0 ? 2 : 0;
			vis.group.position.set(LANE_XS[blockLane] + computeCurveOffset(sim.curve, rb.z), 0, rb.z);
			vis.laser.visible = !rb.disabled;
			vis.group.rotation.y = computeCurveYaw(sim.curve, rb.z);
		}

		for (let i = 0; i < sim.pickups.length; i += 1) {
			const p = sim.pickups[i];
			const vis = this.world.pickups[i];
			vis.mesh.visible = p.active;
			if (!p.active) continue;
			vis.mat.color.setHex(PICKUP_COLORS[p.kind] ?? 0x38bdf8);
			vis.mesh.position.set(
				p.roadX + computeCurveOffset(sim.curve, p.z),
				1.15 + Math.sin(p.spinPhase) * 0.25,
				p.z
			);
			vis.mesh.rotation.y = p.spinPhase;
		}

		for (let i = 0; i < sim.hazards.length; i += 1) {
			const h = sim.hazards[i];
			const vis = this.world.hazards[i];
			vis.group.visible = h.active && !h.triggered;
			if (!vis.group.visible) continue;
			vis.pad.visible = h.kind === 'boost_pad';
			vis.spike.visible = h.kind === 'spike_strip';
			vis.mine.visible = h.kind === 'emp_mine';
			vis.cone.visible = h.kind === 'lane_closure';
			vis.group.position.set(h.roadX + computeCurveOffset(sim.curve, h.z), 0, h.z);
			if (h.kind === 'emp_mine') {
				const pulse = 1 + Math.sin(sim.sirenClock * 18) * 0.16;
				vis.mine.scale.set(pulse, 1, pulse);
			}
		}

		this.bossRig.root.visible = sim.boss.active;
		if (sim.boss.active) {
			this.bossRig.bodyMat.color.setHex(sim.boss.bodyHex);
			this.bossRig.accentMat.color.setHex(sim.boss.accentHex);
			this.bossRig.root.position.set(
				sim.boss.roadX + computeCurveOffset(sim.curve, sim.boss.z),
				0,
				sim.boss.z
			);
		}

		this.chopperRig.root.visible = sim.chopper.active;
		if (sim.chopper.active) {
			this.chopperRig.root.position.set(sim.chopper.roadX, 11.5, sim.chopper.z);
			this.chopperRig.rotor.rotation.y += dt * 28;
		}

		this.updateInstancedEffects(sim, dt, worldSpeed);
	}

	private updateInstancedEffects(sim: MidnightApexSim, dt: number, worldSpeed: number): void {
		for (let i = 0; i < MAX_SPARK_INSTANCES; i += 1) {
			const sp = this.world.sparks[i];
			if (!sp.active) {
				this.dummy.scale.set(0.001, 0.001, 0.001);
				this.dummy.position.set(0, -100, 0);
			} else {
				sp.life -= dt;
				sp.vy -= 26 * dt;
				sp.x += sp.vx * dt;
				sp.y = Math.max(0.1, sp.y + sp.vy * dt);
				sp.z += (sp.vz + worldSpeed * 0.35) * dt;
				const sc = Math.max(0.01, sp.life * 1.6);
				this.dummy.position.set(sp.x, sp.y, sp.z);
				this.dummy.scale.set(sc, sc, sc);
				this.colorScratch.setHex(sp.colorHex);
				this.world.sparkMesh.setColorAt(i, this.colorScratch);
				if (sp.life <= 0) sp.active = false;
			}
			this.dummy.rotation.set(0, 0, 0);
			this.dummy.updateMatrix();
			this.world.sparkMesh.setMatrixAt(i, this.dummy.matrix);
		}
		this.world.sparkMesh.instanceMatrix.needsUpdate = true;
		if (this.world.sparkMesh.instanceColor) this.world.sparkMesh.instanceColor.needsUpdate = true;

		const linesOn = sim.screen === 'racing' && (sim.nitroActive || sim.speedKmh > 275);
		for (let i = 0; i < MAX_SPEEDLINE_INSTANCES; i += 1) {
			const sl = this.world.speedLines[i];
			if (!linesOn) {
				this.dummy.scale.set(0.001, 0.001, 0.001);
				this.dummy.position.set(0, -100, 0);
			} else {
				sl.z += worldSpeed * 1.65 * dt;
				if (sl.z > 12) sl.z -= 190;
				this.dummy.position.set(sl.x + computeCurveOffset(sim.curve, sl.z), sl.y, sl.z);
				this.dummy.scale.set(1, 1, 1);
			}
			this.dummy.rotation.set(0, 0, 0);
			this.dummy.updateMatrix();
			this.world.speedLineMesh.setMatrixAt(i, this.dummy.matrix);
		}
		this.world.speedLineMesh.instanceMatrix.needsUpdate = true;

		if (this.world.weatherMesh.visible) {
			for (let i = 0; i < MAX_WEATHER_INSTANCES; i += 1) {
				const w = this.world.weatherItems[i];
				w.z += (worldSpeed * 0.75 + w.speed * 0.4) * dt;
				if (this.world.weatherMode === 'rain') {
					w.y -= w.speed * dt;
					if (w.y < 0) w.y += 22;
					this.dummy.scale.set(0.6, 1.4, 0.6);
				} else if (this.world.weatherMode === 'embers') {
					w.y += w.speed * 0.25 * dt;
					if (w.y > 22) w.y -= 22;
					this.dummy.scale.set(2.2, 0.2, 2.2);
				} else {
					this.dummy.scale.set(1.6, 0.14, 1.6);
				}
				if (w.z > 16) w.z -= 145;
				this.dummy.position.set(w.x + computeCurveOffset(sim.curve, w.z), w.y, w.z);
				this.dummy.rotation.set(0, 0, 0);
				this.dummy.updateMatrix();
				this.world.weatherMesh.setMatrixAt(i, this.dummy.matrix);
			}
			this.world.weatherMesh.instanceMatrix.needsUpdate = true;
		}
	}

	public render(sim: MidnightApexSim, dt: number, screenShakeEnabled: boolean): void {
		if (this.disposed || this.contextLost) return;
		this.setDistrict(sim.stageIndex);

		// Emit queued sparks from simulation
		for (let i = 0; i < sim.events.sparkCount; i += 1) {
			const sp = sim.sparks[i];
			this.spawnSparks(sp.x, sp.y, sp.z, sp.count, sp.colorHex);
		}

		const isRacing = sim.screen === 'racing';
		const worldSpeed = isRacing ? sim.speedKmh * WORLD_SPEED_SCALE : 14;
		this.scrollEnvironment(sim, worldSpeed * dt);
		this.syncDynamicPools(sim, dt, worldSpeed);

		this.turntableRing.visible = !isRacing;
		if (!isRacing) {
			const pulse = 0.34 + Math.sin(sim.sirenClock * 2.8) * 0.14;
			this.turntableMat.opacity = pulse;
			const accentHex =
				getLiveryById(this.activeLiveryId).accentOverride ??
				getCarById(this.activeCarId).mesh3D.accentHex;
			this.turntableMat.color.setHex(accentHex);
		}

		const playerYaw = isRacing
			? -sim.vx * 0.015 + sim.yawKick
			: sim.sirenClock * 0.38 + this.orbitYaw;
		if (this.activeRealPlayerRig) {
			this.activeRealPlayerRig.root.position.set(isRacing ? sim.roadX : 0, 0, 0);
			this.activeRealPlayerRig.root.rotation.set(
				isRacing ? sim.pitch : 0,
				playerYaw,
				isRacing ? sim.tilt : 0
			);
			const showroomSteer = isRacing ? -sim.vx * 0.016 : Math.sin(sim.sirenClock * 1.1) * 0.24;
			const showroomBrake = isRacing ? sim.pitch > 0.015 : Math.sin(sim.sirenClock * 2.2) > 0.65;
			this.carLoader.animateRig(
				this.activeRealPlayerRig,
				isRacing ? worldSpeed : 3.2,
				showroomSteer,
				showroomBrake,
				dt
			);
		}
		if (this.playerRig && !this.activeRealPlayerRig) {
			this.playerRig.root.position.set(isRacing ? sim.roadX : 0, 0, 0);
			this.playerRig.root.rotation.set(
				isRacing ? sim.pitch : 0,
				playerYaw,
				isRacing ? sim.tilt : 0
			);
			this.playerRig.shieldBubble.visible = sim.shieldCharges > 0;
			this.playerRig.bodyMat.transparent = sim.phaseCloakTimer > 0;
			this.playerRig.bodyMat.opacity = sim.phaseCloakTimer > 0 ? 0.45 : 1;
			const wheelSpin = isRacing ? worldSpeed * dt * 0.9 : dt * 10;
			for (let i = 0; i < this.playerRig.wheels.length; i += 1) {
				this.playerRig.wheels[i].rotation.x -= wheelSpin;
			}
			const flick = 0.85 + Math.sin(sim.sirenClock * 55) * 0.25;
			for (let i = 0; i < this.playerRig.flames.length; i += 1) {
				if (isRacing && sim.nitroActive) {
					this.playerRig.flames[i].scale.set(1.1, 1.1, flick * 1.65);
					this.playerRig.flameMat.color.setHex(
						Math.floor(sim.sirenClock * 24) % 2 === 0 ? 0x38bdf8 : 0xf0abfc
					);
				} else {
					this.playerRig.flames[i].scale.set(0.01, 0.01, 0.01);
				}
			}
		}

		this.empRing.visible = sim.empPulseVisual > 0.02;
		if (this.empRing.visible) {
			const s = 1 + (1 - sim.empPulseVisual) * 14;
			this.empRing.scale.set(s, 1, s);
			this.empRing.position.x = sim.roadX;
			this.empRingMat.opacity = sim.empPulseVisual * 0.65;
		}

		this.headlightPoint.position.set(isRacing ? sim.roadX : 0, 2.0, -5.5);
		this.headlightPoint.intensity = isRacing ? 2.4 : 0.4;

		// Exponentially smoothed camera tracking
		const k = 1 - Math.exp(-7 * dt);
		const fovK = 1 - Math.exp(-6 * dt);
		if (!isRacing) {
			const presets: Readonly<
				Record<'hero' | 'front' | 'side' | 'rear' | 'top', [number, number, number, number]>
			> = {
				hero: [0.62, 3.6, 9.2, 52],
				front: [2.75, 2.0, 7.6, 48],
				side: [1.57, 1.85, 8.2, 46],
				rear: [0.08, 2.2, 7.5, 50],
				top: [0.45, 7.2, 6.2, 50]
			};
			const [baseAng, baseY, r, baseFov] = presets[this.showroomPreset];
			const ang = this.orbitYaw + baseAng;
			this.smoothCamX += (Math.sin(ang) * r - this.smoothCamX) * k;
			this.smoothCamY += (baseY + this.orbitPitch * 2.1 - this.smoothCamY) * k;
			this.smoothCamZ += (Math.cos(ang) * r - this.smoothCamZ) * k;
			this.smoothFov += (baseFov - this.smoothFov) * fovK;
			this.camera.position.set(this.smoothCamX, this.smoothCamY, this.smoothCamZ);
			// Aim slightly below the car so the entire supercar frames cleanly above the Showroom footer
			this.camera.lookAt(0, this.showroomPreset === 'top' ? -0.4 : -1.45, 0);
		} else if (this.camMode === 1) {
			const hoodZ = -Math.max(2.55, getCarById(this.activeCarId).targetLengthM * 0.5 + 0.18);
			this.camera.position.set(sim.roadX, 1.38, hoodZ);
			this.camera.lookAt(sim.roadX + sim.curve * 4.5, 1.05, -48);
			const targetFov = sim.nitroActive ? 88 : 66 + (sim.speedKmh - 120) * 0.04;
			this.smoothFov += (targetFov - this.smoothFov) * fovK;
		} else {
			const dist = this.camMode === 2 ? 6.6 : 8.2;
			const h = this.camMode === 2 ? 2.15 : 3.35;
			const shakeAmt = screenShakeEnabled ? sim.shake : 0;
			const sx = Math.sin(sim.sirenClock * 89) * shakeAmt * 0.65;
			const sy = Math.cos(sim.sirenClock * 73) * shakeAmt * 0.42;
			this.smoothCamX += (sim.roadX * 0.84 + Math.sin(this.orbitYaw) * dist - this.smoothCamX) * k;
			this.smoothCamY += (Math.max(1.2, h + this.orbitPitch * 2.4) - this.smoothCamY) * k;
			this.smoothCamZ += (Math.cos(this.orbitYaw) * dist - this.smoothCamZ) * k;
			this.camera.position.set(this.smoothCamX + sx, this.smoothCamY + sy, this.smoothCamZ);
			this.camera.lookAt(sim.roadX * 0.9 + sim.curve * 2.5, 1.1, -24);
			const f1Fov = sim.stats.isF1 ? (sim.nitroActive ? 84 : 62) : sim.nitroActive ? 86 : 60;
			const targetFov = sim.nitroActive
				? f1Fov
				: f1Fov + ((sim.speedKmh - 120) / (sim.stats.isF1 ? 320 : 240)) * 14;
			this.smoothFov += (targetFov - this.smoothFov) * fovK;
		}
		this.camera.fov = this.smoothFov;
		this.camera.updateProjectionMatrix();
		this.renderer.render(this.scene, this.camera);
	}

	public getMetrics(): GameRenderMetrics {
		return {
			drawCalls: this.renderer.info.render.calls,
			geometries: this.renderer.info.memory.geometries,
			textures: this.renderer.info.memory.textures
		};
	}

	public dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.playerSwapSeq += 1;
		this.manifestAbort.abort();
		this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
		this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
		if (this.activeRealPlayerRig) {
			this.scene.remove(this.activeRealPlayerRig.root);
			this.activeRealPlayerRig = null;
		}
		for (const item of this.copRealOverlays.values()) {
			item.wrapper.parent?.remove(item.wrapper);
		}
		this.copRealOverlays.clear();
		if (this.playerRig) {
			this.scene.remove(this.playerRig.root);
			this.playerRig = null;
		}
		this.carLoader.disposeAll();
		disposeResourceBag(this.playerBag);
		disposeResourceBag(this.worldBag);
		this.scene.clear();
		this.renderer.dispose();
	}
}
