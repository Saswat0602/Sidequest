import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '#lib/platform/loop.js';
import { createVehicleState, stepVehicle } from '#lib/games/kerb-racing/physics/vehicle.js';
import { getTrackById, TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { buildDirectedTrack } from '#lib/games/kerb-racing/track/direction.js';
import { STELVIO_PARK } from '#lib/games/kerb-racing/track/circuits/stelvio-park.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex,
	validateTrackDefinition
} from '#lib/games/kerb-racing/track/surface.js';

describe('6-Level Track Catalog & Reverse Direction Generator', () => {
	it('validates all 6 circuits (Forward & Reverse) with unique IDs, ordered levels, and ordered par times', () => {
		expect(TRACK_CATALOG).toHaveLength(6);
		const seenIds = new Set<string>();

		TRACK_CATALOG.forEach((track, idx) => {
			expect(track.levelNumber).toBe(idx + 1);
			expect(seenIds.has(track.id)).toBe(false);
			seenIds.add(track.id);

			const validation = validateTrackDefinition(track);
			expect(validation.errors).toEqual([]);
			expect(validation.valid).toBe(true);
			expect(validation.totalLength).toBeGreaterThan(750);

			const reversed = buildDirectedTrack(track, 'reverse');
			const revValidation = validateTrackDefinition(reversed);
			expect(revValidation.errors).toEqual([]);
			expect(revValidation.valid).toBe(true);
			expect(Math.abs(revValidation.totalLength - validation.totalLength)).toBeLessThan(1.0);
			expect(reversed.controlPoints[0]).toEqual(track.controlPoints[0]);
			if (track.kerbs.length > 0) {
				expect(reversed.kerbs[0].side).not.toBe(track.kerbs[0].side);
			}

			expect(track.parTimes.gold).toBeLessThan(track.parTimes.silver);
			expect(track.parTimes.silver).toBeLessThan(track.parTimes.bronze);
			expect(getTrackById(track.id).id).toBe(track.id);
		});

		expect(getTrackById('nonexistent-id').id).toBe(TRACK_CATALOG[0].id);
	});

	it('applies uphill/downhill slope gravity along Stelvio Park elevation', () => {
		const index = new TrackSpatialIndex(STELVIO_PARK);
		const scratch = createEmptyTrackProjection();

		// Find straightest uphill and downhill sections on Stelvio Park
		let uphillS = 0.05;
		let maxUpSlope = -Infinity;
		let downhillS = 0.65;
		let maxDownSlope = -Infinity;
		for (let i = 0; i < 200; i += 1) {
			const s = i / 200;
			const sample = index.spline.sampleAt(s);
			if (Math.abs(sample.curvature) > 0.015) continue;
			if (sample.tangent.y > maxUpSlope) {
				maxUpSlope = sample.tangent.y;
				uphillS = s;
			}
			if (-sample.tangent.y > maxDownSlope) {
				maxDownSlope = -sample.tangent.y;
				downhillS = s;
			}
		}

		expect(maxUpSlope).toBeGreaterThan(0.03);
		expect(maxDownSlope).toBeGreaterThan(0.03);

		const uphillCar = createVehicleState(index, uphillS, 0);
		const downhillCar = createVehicleState(index, downhillS, 0);

		for (let step = 0; step < 30; step += 1) {
			stepVehicle(
				uphillCar,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				index,
				FIXED_DT,
				scratch
			);
			stepVehicle(
				downhillCar,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				index,
				FIXED_DT,
				scratch
			);
		}

		expect(uphillCar.hitBarrier).toBe(false);
		expect(downhillCar.hitBarrier).toBe(false);
		expect(downhillCar.speed).toBeGreaterThan(uphillCar.speed + 0.3);
	});
});
