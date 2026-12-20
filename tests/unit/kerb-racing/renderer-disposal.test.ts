import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RacingLineProfile } from '#lib/games/kerb-racing/ai/racing-line.js';
import { createCarMesh } from '#lib/games/kerb-racing/renderer/car-mesh.js';
import {
	buildStartGantryWithLights,
	GANTRY_LIGHT_COUNT
} from '#lib/games/kerb-racing/renderer/gantry.js';
import { createRaceFxPool } from '#lib/games/kerb-racing/renderer/particles.js';
import { createRacingLineMesh } from '#lib/games/kerb-racing/renderer/racing-line-mesh.js';
import {
	getRenderQualityProfile,
	resolveRenderQualityTier
} from '#lib/games/kerb-racing/renderer/quality.js';
import { buildTrackScenery } from '#lib/games/kerb-racing/renderer/scenery.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import {
	ClosedSpline,
	createEmptySplineSample,
	type SplineSample
} from '#lib/games/kerb-racing/track/spline.js';
import { TrackSpatialIndex } from '#lib/games/kerb-racing/track/surface.js';

function sampleTrackSpline(
	controlPoints: (typeof TRACK_CATALOG)[number]['controlPoints']
): SplineSample[] {
	const spline = new ClosedSpline(controlPoints);
	const count = 96;
	const samples: SplineSample[] = [];
	for (let i = 0; i < count; i += 1) {
		const sample = createEmptySplineSample();
		spline.sampleInto(i / count, sample);
		samples.push(sample);
	}
	return samples;
}

describe('Kerb Racing renderer GPU disposal', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('disposes every InstancedMesh buffer in track scenery across all circuit biomes', () => {
		const disposeSpy = vi.spyOn(THREE.InstancedMesh.prototype, 'dispose');

		for (const def of TRACK_CATALOG) {
			disposeSpy.mockClear();
			const samples = sampleTrackSpline(def.controlPoints);
			const scenery = buildTrackScenery(samples, def);

			let instancedCount = 0;
			scenery.group.traverse((obj) => {
				if (obj instanceof THREE.InstancedMesh) {
					instancedCount += 1;
				}
			});
			expect(instancedCount).toBeGreaterThan(0);

			scenery.dispose();
			expect(disposeSpy).toHaveBeenCalledTimes(instancedCount);
		}
	});

	it('disposes both particle and skid InstancedMeshes in createRaceFxPool', () => {
		const disposeSpy = vi.spyOn(THREE.InstancedMesh.prototype, 'dispose');
		const scene = new THREE.Scene();
		const fxPool = createRaceFxPool(scene);

		let instancedCount = 0;
		scene.traverse((obj) => {
			if (obj instanceof THREE.InstancedMesh) {
				instancedCount += 1;
			}
		});
		expect(instancedCount).toBe(2);

		fxPool.dispose();
		expect(disposeSpy).toHaveBeenCalledTimes(2);
		expect(scene.children).toHaveLength(0);
	});

	it('merges car sub-meshes by material and tyre+rim wheels to cut draw calls >= 50% and disposes cleanly', () => {
		const geoDispose = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
		const matDispose = vi.spyOn(THREE.Material.prototype, 'dispose');
		const car = createCarMesh('#b92b27', { nightLights: false, castShadows: true });

		let meshCount = 0;
		let visibleMeshCount = 0;
		car.group.traverse((obj) => {
			if (obj instanceof THREE.Mesh) {
				meshCount += 1;
				let curr: THREE.Object3D | null = obj;
				let visible = true;
				while (curr) {
					if (!curr.visible) visible = false;
					curr = curr.parent;
				}
				if (visible) visibleMeshCount += 1;
			}
		});

		// Unmerged baseline was ~29-30 meshes per car (28 visible at daytime); merged is <= 12 total / 11 visible (>60% cut)
		expect(meshCount).toBeLessThanOrEqual(12);
		expect(visibleMeshCount).toBeLessThanOrEqual(11);

		const lowCar = createCarMesh('#b92b27', { nightLights: false, castShadows: false });
		let anyLowShadow = false;
		lowCar.group.traverse((obj) => {
			if (obj instanceof THREE.Mesh && (obj.castShadow || obj.receiveShadow)) {
				anyLowShadow = true;
			}
		});
		expect(anyLowShadow).toBe(false);

		geoDispose.mockClear();
		matDispose.mockClear();
		car.dispose();
		lowCar.dispose();
		expect(geoDispose).toHaveBeenCalled();
		expect(matDispose).toHaveBeenCalled();
	});

	it('resolves Low/Medium/High quality presets to skip directional shadow maps on coarse/low-core devices', () => {
		vi.stubGlobal('window', {
			innerWidth: 390,
			innerHeight: 844,
			matchMedia: (q: string) => ({ matches: q.includes('pointer: coarse') })
		});
		vi.stubGlobal('navigator', { hardwareConcurrency: 4 });
		expect(resolveRenderQualityTier()).toBe('low');
		expect(getRenderQualityProfile().directionalShadows).toBe(false);

		vi.stubGlobal('window', {
			innerWidth: 1280,
			innerHeight: 720,
			matchMedia: () => ({ matches: false })
		});
		vi.stubGlobal('navigator', { hardwareConcurrency: 4 });
		expect(resolveRenderQualityTier()).toBe('medium');
		expect(getRenderQualityProfile().directionalShadows).toBe(false);

		vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
		expect(resolveRenderQualityTier()).toBe('high');
		expect(getRenderQualityProfile().directionalShadows).toBe(true);
		expect(getRenderQualityProfile().shadowMapSize).toBe(1024);
	});

	it('updates all 5 start gantry red light pods and disposes every geometry and material', () => {
		const geoDispose = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
		const matDispose = vi.spyOn(THREE.Material.prototype, 'dispose');
		const sample = sampleTrackSpline(TRACK_CATALOG[0].controlPoints)[0];
		const sharedGantryMat = new THREE.MeshBasicMaterial({ color: '#141413' });
		const sharedCheckerMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

		const gantry = buildStartGantryWithLights(
			sample,
			TRACK_CATALOG[0].roadHalfWidth,
			sharedGantryMat,
			sharedCheckerMat
		);
		const lightGroup = gantry.group.getObjectByName('start-gantry-lights');
		expect(lightGroup?.children).toHaveLength(GANTRY_LIGHT_COUNT);

		gantry.setLightsLit(3);
		const pod0 = (lightGroup?.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
		const pod3 = (lightGroup?.children[3] as THREE.Mesh).material as THREE.MeshBasicMaterial;
		expect(pod0.color.getHex()).toBe(0xdc2626);
		expect(pod3.color.getHex()).toBe(0x262624);

		gantry.setLightsLit(0);
		expect(pod0.color.getHex()).toBe(0x262624);

		geoDispose.mockClear();
		matDispose.mockClear();
		gantry.dispose();
		expect(geoDispose).toHaveBeenCalledTimes(6);
		expect(matDispose).toHaveBeenCalledTimes(6);
		sharedGantryMat.dispose();
		sharedCheckerMat.dispose();
	});

	it('updates dynamic racing-line vertex colors by speed delta, toggles visibility, and disposes cleanly', () => {
		const index = new TrackSpatialIndex(TRACK_CATALOG[0]);
		const profile = new RacingLineProfile(index);
		const line = createRacingLineMesh(index, profile, true);

		expect(line.mesh.visible).toBe(true);
		const colorAttr = line.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
		const slowSnap = Array.from(colorAttr.array.slice(0, 3));
		line.updateForSpeed(5);
		expect(colorAttr.array[1]).toBeGreaterThan(colorAttr.array[0]); // green > red when slow

		line.updateForSpeed(80);
		expect(colorAttr.array[0]).toBeGreaterThan(colorAttr.array[1]); // red > green when overspeeding
		expect(Array.from(colorAttr.array.slice(0, 3))).not.toEqual(slowSnap);

		line.setVisible(false);
		expect(line.mesh.visible).toBe(false);

		const geoDispose = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
		const matDispose = vi.spyOn(THREE.Material.prototype, 'dispose');
		line.dispose();
		expect(geoDispose).toHaveBeenCalledTimes(1);
		expect(matDispose).toHaveBeenCalledTimes(1);
	});
});
