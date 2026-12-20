import { describe, expect, it } from 'vitest';
import {
	AI_ROSTER,
	createAiDriverRuntime,
	stepAiControl
} from '#lib/games/kerb-racing/ai/driver.js';
import { RacingLineProfile } from '#lib/games/kerb-racing/ai/racing-line.js';
import { LapTimer } from '#lib/games/kerb-racing/game/timing.js';
import { resolveVehicleTuning } from '#lib/games/kerb-racing/physics/catalog.js';
import { createVehicleState, stepVehicle } from '#lib/games/kerb-racing/physics/vehicle.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import { createEmptyInputFrame } from '#lib/platform/input/types.js';

describe('Task 15 — AI Racing Line Profiler & Driver Controller', () => {
	it('reduces target speed before tight corners compared to straights', () => {
		const track = new TrackSpatialIndex(TRACK_CATALOG[2]); // Stelvio Park (sharp alpine bends)
		const profile = new RacingLineProfile(track);

		let minSpeed = Infinity;
		let maxSpeed = 0;
		const sample = { targetD: 0, targetSpeed: 0, curvature: 0 };

		for (let i = 0; i < 256; i += 1) {
			profile.sampleInto(i / 256, sample);
			minSpeed = Math.min(minSpeed, sample.targetSpeed);
			maxSpeed = Math.max(maxSpeed, sample.targetSpeed);
		}

		expect(maxSpeed).toBeGreaterThan(minSpeed + 12);
		expect(minSpeed).toBeGreaterThanOrEqual(13.5);
	});

	it('completes 3 full laps cleanly on all 6 circuits without getting stuck and scales pace by AI difficulty', () => {
		const dt = 1 / 60;
		const maxSteps = 60 * 170; // up to 170 simulated seconds per circuit

		for (const def of TRACK_CATALOG) {
			const track = new TrackSpatialIndex(def);
			const profile = new RacingLineProfile(track);
			const spec = AI_ROSTER[0];
			const runtime = createAiDriverRuntime(spec, 0, 'pro');
			const tuning = resolveVehicleTuning(spec.carId, 'sport');
			const vehicle = createVehicleState(track, 0, 0);
			const timer = new LapTimer();
			const input = createEmptyInputFrame();
			const projection = createEmptyTrackProjection();
			const vehicles = [vehicle];

			let completedLaps = 0;
			let minLapTime = Infinity;

			for (let step = 0; step < maxSteps && completedLaps < 3; step += 1) {
				const prevS = vehicle.trackS;
				stepAiControl(runtime, vehicle, vehicles, profile, track, dt, input);
				stepVehicle(vehicle, input, track, dt, projection, tuning);
				const timing = timer.step(dt, prevS, vehicle.trackS);
				if (timing.completedLapTime !== null) {
					completedLaps += 1;
					minLapTime = Math.min(minLapTime, timing.completedLapTime);
				}
				expect(Number.isFinite(vehicle.x)).toBe(true);
				expect(Number.isFinite(vehicle.z)).toBe(true);
			}

			expect(completedLaps).toBe(3);
			expect(minLapTime).toBeLessThan(def.parTimes.bronze * 1.15);
		}

		// Verify AI difficulty meaningfully separates Rookie vs Ace lap pace
		const timeOneLap = (difficulty: 'rookie' | 'ace'): number => {
			const track = new TrackSpatialIndex(TRACK_CATALOG[0]);
			const profile = new RacingLineProfile(track);
			const spec = AI_ROSTER[1];
			const runtime = createAiDriverRuntime(spec, 0, difficulty);
			const tuning = resolveVehicleTuning(spec.carId, 'sport');
			const vehicle = createVehicleState(track, 0, 0);
			const timer = new LapTimer();
			const input = createEmptyInputFrame();
			const projection = createEmptyTrackProjection();
			const vehicles = [vehicle];
			for (let step = 0; step < 60 * 90; step += 1) {
				const prevS = vehicle.trackS;
				stepAiControl(runtime, vehicle, vehicles, profile, track, dt, input);
				stepVehicle(vehicle, input, track, dt, projection, tuning);
				const timing = timer.step(dt, prevS, vehicle.trackS);
				if (timing.completedLapTime !== null) return timing.completedLapTime;
			}
			return Infinity;
		};
		expect(timeOneLap('ace')).toBeLessThan(timeOneLap('rookie'));
	});
});
