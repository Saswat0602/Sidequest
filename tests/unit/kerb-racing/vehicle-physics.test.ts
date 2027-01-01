import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '#lib/platform/loop.js';
import { resolveVehicleTuning } from '#lib/games/kerb-racing/physics/catalog.js';
import {
	computeMaxSteer,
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

		// Spawn aligned on chicane right inside apex rumble kerb (s = 0.46)
		const kerbOffset = CLUB_CIRCUIT.roadHalfWidth + 0.9;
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

	it('applies Garage upgrades measurably while keeping stock Time Trial physics unchanged', () => {
		const scratch = createEmptyTrackProjection();
		const stockTuning = resolveVehicleTuning('gt3', 'sport');
		const tunedTuning = resolveVehicleTuning(
			'gt3',
			'sport',
			{ engine: 5, aero: 4, brakes: 5, tyres: 5, drs: 5 },
			12
		);
		expect(stockTuning.specClass).toBe('stock');
		expect(tunedTuning.specClass).toBe('tuned');
		expect(tunedTuning.car.engineAccel).toBeGreaterThan(stockTuning.car.engineAccel);
		expect(tunedTuning.car.brakeDecel).toBeGreaterThan(stockTuning.car.brakeDecel);
		expect(tunedTuning.drsBoostScale).toBeGreaterThan(1.1);
		expect(tunedTuning.tyreCoolingScale).toBeGreaterThan(1.3);

		const stockCar = createVehicleState(track, 0.05, 0);
		const tunedCar = createVehicleState(track, 0.05, 0);
		for (let i = 0; i < 120; i += 1) {
			stepVehicle(
				stockCar,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				stockTuning
			);
			stepVehicle(
				tunedCar,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				tunedTuning
			);
		}
		expect(Number.isFinite(tunedCar.speed)).toBe(true);
		expect(tunedCar.speed).toBeGreaterThan(stockCar.speed + 2);
	});

	it('opposes slides via counterSteerAssist, clamps steerAngle to maxSteer, and stabilizes assist vs pro', () => {
		const scratch = createEmptyTrackProjection();
		const assistTuning = resolveVehicleTuning('drift', 'assist');
		const proTuning = resolveVehicleTuning('drift', 'pro');

		// Induce a rightward turn slide (vLat < 0, currentSlip < 0) and verify counter-steer opposes it
		const assistCar = createVehicleState(track, 0.05, 0);
		assistCar.vx = -6;
		assistCar.vz = -35;
		assistCar.forwardSpeed = 35;
		assistCar.lateralSpeed = -6;
		stepVehicle(
			assistCar,
			{ throttle: 0.5, brake: 0, steer: 0, handbrake: false },
			track,
			FIXED_DT,
			scratch,
			assistTuning
		);
		expect(assistCar.steerAngle).toBeLessThan(0);

		// Even at full steer + strong slide, steerAngle stays strictly clamped within active maxSteer
		const clampCar = createVehicleState(track, 0.05, 0);
		const fx = -Math.sin(clampCar.yaw);
		const fz = -Math.cos(clampCar.yaw);
		const rx = Math.cos(clampCar.yaw);
		const rz = -Math.sin(clampCar.yaw);
		clampCar.vx = fx * 45 + rx * 18;
		clampCar.vz = fz * 45 + rz * 18;
		clampCar.forwardSpeed = 45;
		clampCar.lateralSpeed = 18;
		stepVehicle(
			clampCar,
			{ throttle: 1, brake: 0, steer: 1, handbrake: false },
			track,
			FIXED_DT,
			scratch,
			assistTuning
		);
		const maxSteerAt45 = computeMaxSteer(45);
		expect(Math.abs(clampCar.steerAngle)).toBeLessThanOrEqual(maxSteerAt45 + 1e-6);

		// High-speed cornering: Assist must hold lower peak slip angle than Pro
		const runCorner = (tuning: ReturnType<typeof resolveVehicleTuning>): number => {
			const c = createVehicleState(track, 0.05, 0);
			c.vx = -Math.sin(c.yaw) * 48;
			c.vz = -Math.cos(c.yaw) * 48;
			c.forwardSpeed = 48;
			let peakSlip = 0;
			for (let i = 0; i < 60; i += 1) {
				stepVehicle(
					c,
					{ throttle: 1, brake: 0, steer: 1, handbrake: false },
					track,
					FIXED_DT,
					scratch,
					tuning
				);
				peakSlip = Math.max(peakSlip, Math.abs(c.slipAngle));
			}
			return peakSlip;
		};
		expect(runCorner(assistTuning)).toBeLessThan(runCorner(proTuning));

		// High-speed lane change (45 m/s, 0.5s right steer) moves laterally sharply across the track
		const laneCar = createVehicleState(track, 0.05, 0);
		laneCar.vx = -Math.sin(laneCar.yaw) * 45;
		laneCar.vz = -Math.cos(laneCar.yaw) * 45;
		laneCar.forwardSpeed = 45;
		const startD = laneCar.trackD;
		for (let i = 0; i < 30; i += 1) {
			stepVehicle(
				laneCar,
				{ throttle: 0.8, brake: 0, steer: 1, handbrake: false },
				track,
				FIXED_DT,
				scratch,
				resolveVehicleTuning('gt3', 'sport')
			);
		}
		expect(laneCar.trackD - startD).toBeGreaterThan(2.5);
	});

	it('applies physically accurate pitch/roll signs and reverse gear -1', () => {
		const scratch = createEmptyTrackProjection();
		const car = createVehicleState(track, 0.05, 0);

		// Throttle squat: positive pitch lifts the -Z nose up
		for (let i = 0; i < 20; i += 1) {
			stepVehicle(
				car,
				{ throttle: 1, brake: 0, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
		}
		expect(car.pitch).toBeGreaterThan(0);

		// Hard braking dive: negative pitch dips the -Z nose down
		for (let i = 0; i < 20; i += 1) {
			stepVehicle(
				car,
				{ throttle: 0, brake: 1, steer: 0, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
		}
		expect(car.pitch).toBeLessThan(0);

		// Turning right (steer > 0, yawRate < 0) leans left/outside (positive rotation.z)
		const turnCar = createVehicleState(track, 0.05, 0);
		turnCar.vz = -30;
		turnCar.forwardSpeed = 30;
		for (let i = 0; i < 20; i += 1) {
			stepVehicle(
				turnCar,
				{ throttle: 0.5, brake: 0, steer: 1, handbrake: false },
				track,
				FIXED_DT,
				scratch
			);
		}
		expect(turnCar.yawRate).toBeLessThan(0);
		expect(turnCar.roll).toBeGreaterThan(0);

		// Reverse gear -1 in auto and manual modes when reversing past -0.5 m/s
		for (const mode of ['auto', 'manual'] as const) {
			const rev = createVehicleState(track, 0.05, 0);
			for (let i = 0; i < 60; i += 1) {
				stepVehicle(
					rev,
					{ throttle: 0, brake: 1, steer: 0, handbrake: false },
					track,
					FIXED_DT,
					scratch,
					undefined,
					0,
					mode
				);
			}
			expect(rev.forwardSpeed).toBeLessThan(-0.5);
			expect(rev.gear).toBe(-1);
		}
	});
});
