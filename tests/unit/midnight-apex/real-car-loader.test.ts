import { describe, expect, it } from 'vitest';
import {
	type AncestorNode,
	computeModelNormalization,
	hasTrackedAncestor,
	resolveCarModelsBasePath,
	resolveCarThumbUrl,
	selectEvictionIds
} from '#lib/games/midnight-apex/renderer/real-car-loader.js';

describe('RealCarLoader pure helpers', () => {
	it('protects all pinned IDs without dropping them from LRU order', () => {
		const order = ['player', 'cop_charger', 'old_a', 'old_b', 'boss_r34'];
		const pins = new Set(['player', 'cop_charger', 'boss_r34']);
		const plan = selectEvictionIds(order, 4, pins);

		expect(plan.evictIds).toEqual(['old_a']);
		expect(plan.nextOrder).toEqual(['player', 'cop_charger', 'old_b', 'boss_r34']);

		const heavier = selectEvictionIds(order, 3, pins);
		expect(heavier.evictIds).toEqual(['old_a', 'old_b']);
		expect(heavier.nextOrder).toEqual(['player', 'cop_charger', 'boss_r34']);

		// When pinned count exceeds cap, keep pinned IDs intact instead of losing them.
		const overPinned = selectEvictionIds(
			['player', 'cop_1', 'cop_2'],
			2,
			new Set(['player', 'cop_1', 'cop_2'])
		);
		expect(overPinned.evictIds).toEqual([]);
		expect(overPinned.nextOrder).toEqual(['player', 'cop_1', 'cop_2']);
	});

	it('skips nested wheel descendants across 3+ ancestor levels', () => {
		const root: AncestorNode = { parent: null };
		const wheelGroup: AncestorNode = { parent: root };
		const rimGroup: AncestorNode = { parent: wheelGroup };
		const boltMesh: AncestorNode = { parent: rimGroup };
		const hoodMesh: AncestorNode = { parent: root };
		const tracked = new Set<AncestorNode>([wheelGroup]);

		expect(hasTrackedAncestor(boltMesh, tracked)).toBe(true);
		expect(hasTrackedAncestor(rimGroup, tracked)).toBe(true);
		expect(hasTrackedAncestor(wheelGroup, tracked)).toBe(false);
		expect(hasTrackedAncestor(hoodMesh, tracked)).toBe(false);
	});

	it('normalizes X-aligned Sketchfab cars, F1 length, and flipY180 rotation cleanly', () => {
		const normal = computeModelNormalization({ x: 2.0, y: 1.3, z: 4.5 }, 4.71, false);
		expect(normal.rotY).toBeCloseTo(0, 5);
		expect(normal.scale).toBeCloseTo(4.71 / 4.5, 5);

		const sidewaysF1 = computeModelNormalization({ x: 11.1, y: 2.2, z: 4.0 }, 5.55, false);
		expect(sidewaysF1.rotY).toBeCloseTo(Math.PI * 0.5, 5);
		expect(sidewaysF1.scale).toBeCloseTo(5.55 / 11.1, 5);

		const flipped = computeModelNormalization({ x: 2.0, y: 1.2, z: 4.6 }, 4.6, true);
		expect(flipped.rotY).toBeCloseTo(Math.PI, 5);
		expect(flipped.scale).toBeCloseTo(1, 5);
	});

	it('normalizes optional CDN base URLs and rewrites manifest thumbnails safely', () => {
		expect(resolveCarModelsBasePath()).toBe('/models/cars/');
		expect(resolveCarModelsBasePath('   ')).toBe('/models/cars/');
		expect(resolveCarModelsBasePath('//evil.example/models')).toBe('/models/cars/');
		expect(resolveCarModelsBasePath('javascript:alert(1)')).toBe('/models/cars/');
		expect(resolveCarModelsBasePath('/custom/cars')).toBe('/custom/cars/');
		expect(resolveCarModelsBasePath('https://pub-abc.r2.dev')).toBe(
			'https://pub-abc.r2.dev/models/cars/'
		);
		expect(resolveCarModelsBasePath('https://cdn.example.com/models/cars/')).toBe(
			'https://cdn.example.com/models/cars/'
		);

		const r2Base = 'https://pub-abc.r2.dev/models/cars/';
		expect(resolveCarThumbUrl('/models/cars/thumbs/nissan_gtr_r35.png', r2Base)).toBe(
			'https://pub-abc.r2.dev/models/cars/thumbs/nissan_gtr_r35.png'
		);
		expect(resolveCarThumbUrl('thumbs/nissan_gtr_r35.png', r2Base)).toBe(
			'https://pub-abc.r2.dev/models/cars/thumbs/nissan_gtr_r35.png'
		);
		expect(resolveCarThumbUrl('https://other.example/x.png', r2Base)).toBe(
			'https://other.example/x.png'
		);
		expect(resolveCarThumbUrl('/models/cars/thumbs/nissan_gtr_r35.png', '/models/cars/')).toBe(
			'/models/cars/thumbs/nissan_gtr_r35.png'
		);
	});
});
