import { describe, expect, it } from 'vitest';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import {
	createEmptyTrackProjection,
	SURFACE_PHYSICS,
	TrackSpatialIndex,
	validateTrackDefinition
} from '#lib/games/kerb-racing/track/surface.js';

describe('TrackSpatialIndex & CLUB_CIRCUIT', () => {
	const index = new TrackSpatialIndex(CLUB_CIRCUIT);

	it('validates CLUB_CIRCUIT closed-loop geometry with sufficient clearance', () => {
		const validation = validateTrackDefinition(CLUB_CIRCUIT);
		expect(validation.valid).toBe(true);
		expect(validation.errors).toEqual([]);
		expect(validation.totalLength).toBeGreaterThan(700);
		expect(validation.minNonAdjacentClearance).toBeGreaterThan(30);
	});

	it('projects centerline points to asphalt with near-zero lateral offset', () => {
		const out = createEmptyTrackProjection();
		for (const s of [0, 0.18, 0.45, 0.75, 0.92]) {
			const sample = index.spline.sampleAt(s);
			index.projectPointInto(sample.position.x, sample.position.z, out, s);
			expect(Math.abs(out.d)).toBeLessThan(0.25);
			expect(out.surface).toBe('asphalt');
			expect(out.properties).toEqual(SURFACE_PHYSICS.asphalt);
			expect(out.withinBarriers).toBe(true);
		}
	});

	it('classifies flat and rumble kerbs and grass runoff deterministically', () => {
		const out = createEmptyTrackProjection();

		// Turn 1 flat right kerb (startS 0.14..0.24)
		const turn1Sample = index.spline.sampleAt(0.19);
		const kerbRightOffset = CLUB_CIRCUIT.roadHalfWidth + 0.9;
		index.projectPointInto(
			turn1Sample.position.x + turn1Sample.right.x * kerbRightOffset,
			turn1Sample.position.z + turn1Sample.right.z * kerbRightOffset,
			out
		);
		expect(out.surface).toBe('kerb_flat');
		expect(out.properties.grip).toBeGreaterThan(1.0);

		// Chicane right inside apex rumble kerb (startS 0.42..0.50)
		const chicaneSample = index.spline.sampleAt(0.47);
		const kerbRightRumbleOffset = CLUB_CIRCUIT.roadHalfWidth + 0.9;
		index.projectPointInto(
			chicaneSample.position.x + chicaneSample.right.x * kerbRightRumbleOffset,
			chicaneSample.position.z + chicaneSample.right.z * kerbRightRumbleOffset,
			out
		);
		expect(out.surface).toBe('kerb_rumble');
		expect(out.properties.bumpAmplitude).toBeGreaterThan(0.02);

		// Off-track grass inside barriers
		const straightSample = index.spline.sampleAt(0.05);
		const grassOffset = CLUB_CIRCUIT.roadHalfWidth + 3.0;
		index.projectPointInto(
			straightSample.position.x + straightSample.right.x * grassOffset,
			straightSample.position.z + straightSample.right.z * grassOffset,
			out
		);
		expect(out.surface).toBe('grass');
		expect(out.withinBarriers).toBe(true);

		// Beyond barriers
		const outsideOffset = CLUB_CIRCUIT.roadHalfWidth + CLUB_CIRCUIT.runoffWidth + 2.0;
		index.projectPointInto(
			straightSample.position.x + straightSample.right.x * outsideOffset,
			straightSample.position.z + straightSample.right.z * outsideOffset,
			out
		);
		expect(out.withinBarriers).toBe(false);
	});
});
