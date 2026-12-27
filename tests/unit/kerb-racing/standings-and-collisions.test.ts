import { describe, expect, it } from 'vitest';
import {
	advanceUnwrappedProgress,
	estimateCircuitReferenceSpeed,
	type RaceEntrantState,
	updateRaceStandings
} from '#lib/games/kerb-racing/game/standings.js';
import {
	computeSlipstreamFactor,
	resolveCarCollisions
} from '#lib/games/kerb-racing/physics/collisions.js';
import { createVehicleState, stepVehicle } from '#lib/games/kerb-racing/physics/vehicle.js';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import {
	createEmptyTrackProjection,
	TrackSpatialIndex
} from '#lib/games/kerb-racing/track/surface.js';
import { createEmptyInputFrame } from '#lib/platform/input/types.js';

describe('Task 16 — Car Collisions, Slipstream & Standings', () => {
	it('separates colliding cars cleanly without infinite overlap or extreme launch spikes', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const projection = createEmptyTrackProjection();
		const carA = createVehicleState(track, 0.05, 0);
		const carB = createVehicleState(track, 0.052, 0.2);

		// Place cars partially overlapping moving toward each other
		carA.x = carB.x - 0.5;
		carA.z = carB.z - 0.6;
		carA.vx = 18;
		carA.vz = 14;
		carB.vx = -12;
		carB.vz = -10;

		const cars = [carA, carB];
		const playerImpact = resolveCarCollisions(cars, track, projection);

		const distAfter = Math.hypot(carB.x - carA.x, carB.z - carA.z);
		expect(distAfter).toBeGreaterThanOrEqual(1.85);
		expect(playerImpact).toBeGreaterThan(0);
		expect(Number.isFinite(carA.vx) && Number.isFinite(carB.vx)).toBe(true);
		expect(carA.speed).toBeLessThan(35);
		expect(carB.speed).toBeLessThan(35);
	});

	it('grants measurable slipstream speed advantage behind a leading car', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const projA = createEmptyTrackProjection();
		const projB = createEmptyTrackProjection();
		const input = createEmptyInputFrame();
		input.throttle = 1;

		const lead = createVehicleState(track, 0.03, 0);
		const chaser = createVehicleState(track, 0.015, 0);
		const solo = createVehicleState(track, 0.015, 0);

		const leadSample = track.spline.sampleAt(0.03);
		lead.vx = leadSample.tangent.x * 38;
		lead.vz = leadSample.tangent.z * 38;
		lead.forwardSpeed = 38;

		const chaseSample = track.spline.sampleAt(0.015);
		chaser.vx = chaseSample.tangent.x * 38;
		chaser.vz = chaseSample.tangent.z * 38;
		chaser.forwardSpeed = 38;
		solo.vx = chaser.vx;
		solo.vz = chaser.vz;
		solo.forwardSpeed = 38;

		const pack = [chaser, lead];
		for (let i = 0; i < 90; i += 1) {
			const slip = computeSlipstreamFactor(0, pack, track.totalLength);
			stepVehicle(chaser, input, track, 1 / 60, projA, undefined, slip);
			stepVehicle(lead, input, track, 1 / 60, projB);
			stepVehicle(solo, input, track, 1 / 60, projB);
		}

		expect(chaser.speed).toBeGreaterThan(solo.speed + 0.5);
	});

	it('sorts overtakes accurately and locks final order once cars cross the finish line', () => {
		const entries: RaceEntrantState[] = [
			{
				id: 'p1',
				name: 'Player',
				isPlayer: true,
				liveryHex: '#b92b27',
				lap: 1,
				trackS: 0.96,
				unwrappedProgress: -0.04,
				finished: false,
				finishTime: null,
				bestLapTime: null,
				position: 2,
				gapToLeaderSeconds: 0
			},
			{
				id: 'ai1',
				name: 'K. Lindqvist',
				isPlayer: false,
				liveryHex: '#255387',
				lap: 1,
				trackS: 0.985,
				unwrappedProgress: -0.015,
				finished: false,
				finishTime: null,
				bestLapTime: null,
				position: 1,
				gapToLeaderSeconds: 0
			}
		];

		// Grid start order: ai1 ahead of player
		updateRaceStandings(entries, 1000);
		expect(entries[0].id).toBe('ai1');
		expect(entries[0].position).toBe(1);
		expect(entries[1].id).toBe('p1');
		expect(entries[1].position).toBe(2);

		// Player overtakes across start/finish line into s = 0.05
		advanceUnwrappedProgress(entries[1], 0.96, 0.05);
		advanceUnwrappedProgress(entries[0], 0.985, 0.01);
		updateRaceStandings(entries, 1000);
		expect(entries[0].id).toBe('p1');
		expect(entries[0].position).toBe(1);

		// Lock finish order even if trailing car has higher unwrapped distance later
		entries[1].finished = true;
		entries[1].finishTime = 62.4;
		entries[0].finished = true;
		entries[0].finishTime = 62.9;
		entries[0].unwrappedProgress = 3.2;
		entries[1].unwrappedProgress = 3.05;

		updateRaceStandings(entries, 1000);
		expect(entries[0].id).toBe('ai1');
		expect(entries[0].gapToLeaderSeconds).toBe(0);
		expect(entries[1].id).toBe('p1');
		expect(entries[1].gapToLeaderSeconds).toBeCloseTo(0.5, 4);
	});

	it('excludes finished cars from collisions and slipstream and scales reference speed by circuit', () => {
		const track = new TrackSpatialIndex(CLUB_CIRCUIT);
		const projection = createEmptyTrackProjection();
		const carA = createVehicleState(track, 0.05, 0);
		const carB = createVehicleState(track, 0.051, 0);
		carA.x = carB.x - 0.4;
		carA.z = carB.z - 0.4;
		carA.vx = 25;
		carA.vz = -20;
		carA.forwardSpeed = 30;
		carB.vx = 0;
		carB.vz = 0;

		const finishedFlags = new Uint8Array([0, 1]);
		expect(resolveCarCollisions([carA, carB], track, projection, finishedFlags)).toBe(0);
		expect(computeSlipstreamFactor(0, [carA, carB], track.totalLength, finishedFlags)).toBe(0);

		const clubSpeed = estimateCircuitReferenceSpeed(1100, 32, 1.0);
		const fastCircuitSpeed = estimateCircuitReferenceSpeed(2400, 42, 1.1);
		expect(fastCircuitSpeed).toBeGreaterThan(clubSpeed + 10);
	});
});
