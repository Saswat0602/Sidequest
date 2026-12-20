import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '#lib/platform/loop.js';
import { resolveVehicleTuning } from '#lib/games/kerb-racing/physics/catalog.js';
import {
	createVehicleState,
	resetVehicleToCenterline,
	stepVehicle
} from '#lib/games/kerb-racing/physics/vehicle.js';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';

describe('Sim-cade vehicle physics', () => {
	const track = new TrackSpatialIndex(CLUB_CIRCUIT);

	it('accelerates smoothly in a straight line and brakes hard deterministically', () => {
		const car = createVehicleState(track, 0, 0);
		const scratch = createEmptyTrackProjection();

		// Full throttle for 3 seconds (180 fixed steps)
		for (let i = 0; i < 180; i += 1) {
			stepVehicle(
				car,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
		}
		const peakSpeed = car.speed;
		expect(peakSpeed).toBeGreaterThan(35);
		expect(car.gear).toBeGreaterThanOrEqual(3);
		expect(car.rpm).toBeGreaterThan(4000);

		// Hard braking for 2 seconds
		for (let i = 0; i < 120; i += 1) {
			stepVehicle(
				car,
				{ throttle: 0, brake: 1, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
		}
		expect(car.speed).toBeLessThan(peakSpeed * 0.35);
	});

	it('produces measurable kerb heave on rumble kerbs and slows car on grass', () => {
		const scratch = createEmptyTrackProjection();

		// Drive along asphalt vs grass at identical initial speed
		const asphaltCar = createVehicleState(track, 0.02, 0);
		const grassCar = createVehicleState(track, 0.02, CLUB_CIRCUIT.roadHalfWidth + 3.2);
		asphaltCar.vx = 0;
		asphaltCar.vz = -30;
		grassCar.vx = 0;
		grassCar.vz = -30;

		for (let i = 0; i < 90; i += 1) {
			stepVehicle(
				asphaltCar,
				{ throttle: 0, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
			stepVehicle(
				grassCar,
				{ throttle: 0, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
		}
		expect(grassCar.surface).toBe('grass');
		expect(grassCar.speed).toBeLessThan(asphaltCar.speed - 2.0);

		// Spawn aligned on chicane left rumble kerb (s = 0.46)
		const kerbOffset = -(CLUB_CIRCUIT.roadHalfWidth + 0.9);
		const kerbCar = createVehicleState(track, 0.46, kerbOffset);
		let maxHeave = 0;
		for (let i = 0; i < 30; i += 1) {
			stepVehicle(
				kerbCar,
				{ throttle: 0.8, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
			maxHeave = Math.max(maxHeave, Math.abs(kerbCar.suspensionHeave));
		}
		expect(maxHeave).toBeGreaterThan(0.004);
	});

	it('contains car within outer track barriers without tunneling or NaNs', () => {
		const car = createVehicleState(track, 0.02, 0);
		const scratch = createEmptyTrackProjection();
		let barrierHitSeen = false;

		for (let i = 0; i < 240; i += 1) {
			stepVehicle(
				car,
				{ throttle: 1, brake: 0, steer: 1, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
			if (car.hitBarrier) {
				barrierHitSeen = true;
			}
			expect(Number.isFinite(car.x)).toBe(true);
			expect(Number.isFinite(car.z)).toBe(true);
			expect(Math.abs(car.trackD)).toBeLessThanOrEqual(track.barrierHalfWidth + 0.05);
		}
		expect(barrierHitSeen).toBe(true);

		resetVehicleToCenterline(car, track);
		expect(car.speed).toBe(0);
		expect(Math.abs(car.trackD)).toBeLessThan(0.1);
	});

	it('differentiates chassis physics, raises tyreHeat under slides, clamps manual gears, and activates DRS', () => {
		const scratch = createEmptyTrackProjection();
		const v10 = createVehicleState(track, 0.05, 0);
		const drift = createVehicleState(track, 0.05, 0);
		const v10Tuning = resolveVehicleTuning('v10', 'sport');
		const driftTuning = resolveVehicleTuning('drift', 'sport');

		// Full throttle on CLUB_CIRCUIT main-straight DRS zone (s = 0.03..0.13)
		for (let i = 0; i < 90; i += 1) {
			stepVehicle(
				v10,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				v10Tuning
			);
			stepVehicle(
				drift,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				driftTuning
			);
		}
		expect(v10.drsActive).toBe(true);
		expect(v10.speed).toBeGreaterThan(drift.speed + 2);

		// Sustained slide raises tyreHeat
		const slideCar = createVehicleState(track, 0.04, 0);
		const baseHeat = slideCar.tyreHeat;
		for (let i = 0; i < 60; i += 1) {
			stepVehicle(
				slideCar,
				{ throttle: 1, brake: 0, steer: 1, handbrake: i > 20 },
				track,
				FIXED_DT,
				scratch,
				driftTuning
			);
		}
		expect(slideCar.tyreHeat).toBeGreaterThan(baseHeat + 0.08);
		expect(slideCar.tyreHeat).toBeLessThanOrEqual(1);

		// Manual shifting clamps strictly to 1..gearTopSpeeds.length
		const manual = createVehicleState(track, 0.03, 0);
		stepVehicle(
			manual,
			{ throttle: 1, brake: 0, steer: 0, handbrake: false, shiftDownPressed: true },
			track,
			FIXED_DT,
			scratch,
			v10Tuning,
			0,
			'manual'
		);
		expect(manual.gear).toBe(1);
		stepVehicle(
			manual,
			{ throttle: 1, brake: 0, steer: 0, handbrake: false, shiftUpPressed: true },
			track,
			FIXED_DT,
			scratch,
			v10Tuning,
			0,
			'manual'
		);
		expect(manual.gear).toBe(2);
	});
});
