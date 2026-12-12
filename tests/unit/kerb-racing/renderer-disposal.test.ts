import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRaceFxPool } from '#lib/games/kerb-racing/renderer/particles.js';
import { buildTrackScenery } from '#lib/games/kerb-racing/renderer/scenery.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import {
	ClosedSpline,
	createEmptySplineSample,
	type SplineSample
} from '#lib/games/kerb-racing/track/spline.js';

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
});
