import { describe, expect, it } from 'vitest';
import { FIXED_DT, FixedStepAccumulator, MAX_FRAME_DT } from '#lib/platform/loop.js';
import {
	ClosedSpline,
	createEmptySplineSample,
	type Vec3
} from '#lib/games/kerb-racing/track/spline.js';

function createCirclePoints(radius: number, count: number): Vec3[] {
	const pts: Vec3[] = [];
	for (let i = 0; i < count; i += 1) {
		const angle = (i / count) * Math.PI * 2;
		pts.push({
			x: Math.sin(angle) * radius,
			y: 0,
			z: -Math.cos(angle) * radius
		});
	}
	return pts;
}

describe('FixedStepAccumulator', () => {
	it('produces identical total steps across 30Hz, 60Hz, and 120Hz frame cadences', () => {
		const runSchedule = (frameDt: number, frameCount: number): number => {
			const acc = new FixedStepAccumulator();
			let invoked = 0;
			for (let i = 0; i < frameCount; i += 1) {
				acc.advance(frameDt, (dt) => {
					expect(dt).toBe(FIXED_DT);
					invoked += 1;
				});
			}
			return invoked;
		};

		expect(runSchedule(1 / 60, 60)).toBe(60);
		expect(runSchedule(1 / 30, 30)).toBe(60);
		expect(runSchedule(1 / 120, 120)).toBe(60);
	});

	it('clamps huge frame deltas to MAX_FRAME_DT and ignores invalid deltas', () => {
		const acc = new FixedStepAccumulator();
		const spike = acc.advance(5.0, () => {});
		expect(spike.clampedDt).toBe(MAX_FRAME_DT);
		expect(spike.steps).toBe(Math.floor(MAX_FRAME_DT / FIXED_DT));

		acc.reset();
		const invalid = acc.advance(-0.5, () => {});
		expect(invalid.steps).toBe(0);
		expect(invalid.clampedDt).toBe(0);

		const nanResult = acc.advance(Number.NaN, () => {});
		expect(nanResult.steps).toBe(0);
		expect(nanResult.alpha).toBe(0);
	});
});

describe('ClosedSpline', () => {
	it('rejects fewer than 4 control points', () => {
		expect(
			() =>
				new ClosedSpline([
					{ x: 0, y: 0, z: 0 },
					{ x: 10, y: 0, z: 0 },
					{ x: 10, y: 0, z: 10 }
				])
		).toThrow(RangeError);
	});

	it('maintains loop closure continuity, orthonormal frames, and uniform arc-length', () => {
		const radius = 50;
		const spline = new ClosedSpline(createCirclePoints(radius, 16));
		const expectedCircumference = 2 * Math.PI * radius;
		expect(spline.getTotalLength()).toBeCloseTo(expectedCircumference, -1);

		const start = spline.sampleAt(0);
		const nearEnd = spline.sampleAt(0.9999);
		expect(
			Math.hypot(start.position.x - nearEnd.position.x, start.position.z - nearEnd.position.z)
		).toBeLessThan(0.1);

		const sample = createEmptySplineSample();
		for (let i = 0; i < 8; i += 1) {
			spline.sampleInto(i / 8, sample);
			const tLen = Math.hypot(sample.tangent.x, sample.tangent.y, sample.tangent.z);
			const rLen = Math.hypot(sample.right.x, sample.right.y, sample.right.z);
			const dotTR =
				sample.tangent.x * sample.right.x +
				sample.tangent.y * sample.right.y +
				sample.tangent.z * sample.right.z;

			expect(tLen).toBeCloseTo(1, 5);
			expect(rLen).toBeCloseTo(1, 5);
			expect(dotTR).toBeCloseTo(0, 5);
			// Clockwise circle in XZ (+X east, -Z north) yields positive right-turn curvature ~ 1/R
			expect(sample.curvature).toBeCloseTo(1 / radius, 2);
		}
	});

	it('flips curvature sign across left and right corners', () => {
		// Figure-free kidney/chicane loop with a clear right curve and left indentation
		const pts: Vec3[] = [
			{ x: 0, y: 0, z: -80 },
			{ x: 60, y: 0, z: -80 },
			{ x: 80, y: 0, z: -20 },
			{ x: 30, y: 0, z: 0 }, // inward left bend
			{ x: 80, y: 0, z: 40 },
			{ x: 50, y: 0, z: 80 },
			{ x: -50, y: 0, z: 80 },
			{ x: -70, y: 0, z: 0 }
		];
		const spline = new ClosedSpline(pts);
		let minCurv = Infinity;
		let maxCurv = -Infinity;
		for (let i = 0; i < 100; i += 1) {
			const { curvature } = spline.sampleAt(i / 100);
			minCurv = Math.min(minCurv, curvature);
			maxCurv = Math.max(maxCurv, curvature);
		}
		expect(minCurv).toBeLessThan(-0.01);
		expect(maxCurv).toBeGreaterThan(0.01);
	});
});
