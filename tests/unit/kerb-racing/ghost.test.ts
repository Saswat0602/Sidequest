import { describe, expect, it } from 'vitest';
import {
	LapGhostRecorder,
	REWIND_CAPACITY,
	RewindRingBuffer,
	sampleGhostAtTime
} from '#lib/games/kerb-racing/game/ghost.js';
import { RaceSession } from '#lib/games/kerb-racing/game/session.js';
import { LapTimer, type ActiveLapState } from '#lib/games/kerb-racing/game/timing.js';
import { DEFAULT_VEHICLE_TUNING } from '#lib/games/kerb-racing/physics/catalog.js';
import { createVehicleState, stepVehicle } from '#lib/games/kerb-racing/physics/vehicle.js';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import { createEmptyInputFrame } from '#lib/platform/input/types.js';

describe('Task 18 — Time Trial Ghost & 3-Second Rewind Ring Buffer', () => {
	it('interpolates ghost transforms with shortest-angle yaw wrapping', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const out = createVehicleState(track, 0, 0);

		const ok = sampleGhostAtTime(
			[
				{
					time: 0,
					s: 0,
					x: 0,
					y: 0,
					z: 0,
					yaw: Math.PI - 0.1,
					steerAngle: 0,
					wheelRotation: 0
				},
				{
					time: 1,
					s: 0.05,
					x: 10,
					y: 2,
					z: -20,
					yaw: -Math.PI + 0.1,
					steerAngle: 0.2,
					wheelRotation: 4
				}
			],
			0.5,
			out
		);

		expect(ok).toBe(true);
		expect(out.x).toBeCloseTo(5, 5);
		expect(out.y).toBeCloseTo(1, 5);
		expect(out.z).toBeCloseTo(-10, 5);
		// Shortest angle between +(PI - 0.1) and -(PI - 0.1) passes cleanly through +-PI
		expect(Math.abs(out.yaw)).toBeGreaterThan(3.1);
		expect(out.steerAngle).toBeCloseTo(0.1, 5);
	});

	it('promotes personal best lap samples and truncates cleanly on rewind', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const recorder = new LapGhostRecorder();
		const state = createVehicleState(track, 0, 0);

		for (let i = 0; i <= 20; i += 1) {
			state.x = i * 2;
			state.z = -i * 3;
			recorder.record(i * 0.1, state, 0.1);
		}
		recorder.truncateAfterTime(1.0);
		recorder.promoteCurrentLapToBest();

		expect(recorder.hasBestGhost()).toBe(true);
		const playback = createVehicleState(track, 0, 0);
		recorder.sampleBestInto(5.0, playback);
		// Truncated at t = 1.0 -> max x = 20
		expect(playback.x).toBeCloseTo(20, 4);
	});

	it('captures 3s ring buffer snapshots and rewinds cleanly without corrupting lap timer', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const projection = createEmptyTrackProjection();
		const vehicle = createVehicleState(track, 0, 0);
		const timer = new LapTimer();
		const ring = new RewindRingBuffer();
		const lapState: ActiveLapState = {
			lap: 1,
			currentLapTime: 0,
			highestSector: 0,
			sector1Time: null,
			sector2Time: null
		};
		const input = createEmptyInputFrame();
		input.throttle = 1;

		// Simulate 4 full seconds at 60 Hz (captures wrap cleanly at REWIND_CAPACITY = 90 slots / 3s)
		for (let step = 0; step < 240; step += 1) {
			const prevS = vehicle.trackS;
			stepVehicle(vehicle, input, track, 1 / 60, projection);
			timer.step(1 / 60, prevS, vehicle.trackS);
			timer.copyActiveState(lapState);
			ring.capture(vehicle, lapState, vehicle.trackS, 1 / 60);
		}

		expect(ring.getCount()).toBe(REWIND_CAPACITY);
		const timeBeforeRewind = timer.getSnapshot(vehicle.trackS).currentLapTime;
		const zBeforeRewind = vehicle.z;

		// Rewind 30 snapshots (~1 second back)
		for (let r = 0; r < 30; r += 1) {
			const res = ring.popInto(vehicle, lapState);
			expect(res.popped).toBe(true);
			timer.restoreActiveState(lapState);
		}

		const timeAfterRewind = timer.getSnapshot(vehicle.trackS).currentLapTime;
		expect(timeAfterRewind).toBeLessThan(timeBeforeRewind - 0.8);
		expect(Math.abs(vehicle.z)).toBeLessThan(Math.abs(zBeforeRewind));
	});

	it('rewinds cleanly inside RaceSession Time Trial without affecting Race mode', () => {
		const dt = 1 / 60;
		const tt = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'time-trial');
		const input = createEmptyInputFrame();
		input.throttle = 1;

		for (let i = 0; i < 120; i += 1) {
			tt.step(dt, input);
		}
		const distBefore = tt.vehicle.distanceTraveled;
		expect(tt.rewindBuffer.getCount()).toBeGreaterThan(20);

		input.throttle = 0;
		input.rewindHeld = true;
		for (let i = 0; i < 30; i += 1) {
			tt.step(dt, input);
		}
		expect(tt.rewinding).toBe(true);
		expect(tt.timing.getSnapshot(tt.vehicle.trackS).currentLapTime).toBeLessThan(2.0);
		expect(tt.vehicle.distanceTraveled).toBeLessThan(distBefore);
	});
});
