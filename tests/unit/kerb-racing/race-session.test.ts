import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/games/kerb-racing/progression/session-sync.js', () => ({
	submitVerifiedKerbScore: vi.fn(),
	fetchOwnerTimeTrialGhost: vi.fn(() => Promise.resolve(null)),
	saveOwnerTimeTrialGhost: vi.fn()
}));

import { processRaceFinishOutcome } from '#lib/games/kerb-racing/game/app-economy.js';
import { buildSessionResultSummary } from '#lib/games/kerb-racing/game/canvas-sync.js';
import { RaceSession } from '#lib/games/kerb-racing/game/session.js';
import { DEFAULT_VEHICLE_TUNING } from '#lib/games/kerb-racing/physics/catalog.js';
import { createDefaultCareerSave } from '#lib/games/kerb-racing/progression/career.js';
import { TRACK_CATALOG } from '#lib/games/kerb-racing/track/catalog.js';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import { createEmptyInputFrame } from '#lib/platform/input/types.js';

describe('Task 17 — RaceSession Grid Start & F1 Launch Control', () => {
	it('spawns 4/6/8 cars per circuit level in race mode and 1 car in time trial', () => {
		for (const track of TRACK_CATALOG) {
			const race = new RaceSession(track, DEFAULT_VEHICLE_TUNING, 'race');
			expect(race.vehicles.length).toBe(track.gridSize);
			expect(race.aiSlots.length).toBe(track.gridSize - 1);
			expect(race.countdownActive).toBe(true);
			expect(race.standings[race.standings.length - 1].isPlayer).toBe(true);
		}

		const tt = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'time-trial');
		expect(tt.vehicles.length).toBe(1);
		expect(tt.aiSlots.length).toBe(0);
		expect(tt.countdownActive).toBe(false);
	});

	it('holds grid during 5-light countdown and rewards sweet-spot launch RPM', () => {
		const dt = 1 / 60;
		const session = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'race');
		const input = createEmptyInputFrame();

		let ticks = 0;
		let lightsOutSeen = false;
		let launchRating: string | null = null;

		for (let i = 0; i < 200; i += 1) {
			// Feather throttle inside the 0.60..0.82 RPM sweet spot before Lights Out
			input.throttle = session.launchRpmNormalized < 0.72 ? 1 : 0;
			const events = session.step(dt, input);
			if (events.countdownTick) ticks += 1;
			if (session.countdownActive) {
				expect(session.vehicle.speed).toBe(0);
			}
			if (events.lightsOut) {
				lightsOutSeen = true;
				launchRating = events.launchRating;
				break;
			}
		}

		expect(ticks).toBe(5);
		expect(lightsOutSeen).toBe(true);
		expect(launchRating).toBe('perfect');
		expect(session.vehicle.speed).toBeCloseTo(4.5, 4);
		expect(session.countdownActive).toBe(false);
	});

	it('honors custom RaceConfig (0..11 rivals, custom laps, and reverse track direction)', () => {
		const solo = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'race', '#b92b27', {
			gridRivals: 0,
			laps: 1,
			aiDifficulty: 'rookie',
			direction: 'forward'
		});
		expect(solo.vehicles.length).toBe(1);
		expect(solo.targetLaps).toBe(1);

		const fullGrid = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'race', '#b92b27', {
			gridRivals: 11,
			laps: 10,
			aiDifficulty: 'ace',
			direction: 'reverse'
		});
		expect(fullGrid.vehicles.length).toBe(12);
		expect(fullGrid.aiSlots.length).toBe(11);
		expect(fullGrid.targetLaps).toBe(10);
		expect(fullGrid.direction).toBe('reverse');
		expect(fullGrid.aiDifficulty).toBe('ace');
	});

	it('tracks wallHits rising edges in time trial and resets counters on restart', () => {
		const session = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'time-trial');
		const input = createEmptyInputFrame();
		input.throttle = 1;
		input.steer = 1;
		for (let i = 0; i < 240; i += 1) session.step(1 / 60, input);
		expect(session.wallHits).toBeGreaterThan(0);
		expect(session.lapWallHits).toBe(session.wallHits);
		session.restart(false);
		expect(session.wallHits).toBe(0);
		expect(session.lapWallHits).toBe(0);
		expect(session.lastCompletedLapWallHits).toBe(0);
	});

	it('ends race cleanly with DNF when player stays stopped and AI racers finish, slowing finished AI and keeping 0 XP/Cr', () => {
		const dt = 1 / 60;
		const session = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'race', '#b92b27', {
			gridRivals: 2,
			laps: 1,
			aiDifficulty: 'pro',
			direction: 'forward'
		});
		const input = createEmptyInputFrame();
		let dnfEventSeen = false;

		for (let i = 0; i < 60 * 120; i += 1) {
			const events = session.step(dt, input);
			if (events.sessionCompleted) {
				dnfEventSeen = true;
				expect(events.completedLapTime).toBeNull();
				break;
			}
		}

		expect(dnfEventSeen).toBe(true);
		expect(session.sessionComplete).toBe(true);
		expect(session.playerDnf).toBe(true);
		expect(session.aiSlots.every((slot) => slot.entry.finished)).toBe(true);
		expect(session.aiSlots.every((slot) => slot.completedLaps === 1)).toBe(true);
		// Finished AI decelerates into cool-down instead of racing indefinitely at full speed
		for (const slot of session.aiSlots) {
			expect(slot.vehicle.speed).toBeLessThan(12);
		}

		const summary = buildSessionResultSummary(session);
		expect(summary.dnf).toBe(true);
		expect(summary.lapTimes.length).toBe(0);

		const save = createDefaultCareerSave(TRACK_CATALOG);
		const outcome = processRaceFinishOutcome({
			save,
			activeTrack: CLUB_CIRCUIT,
			summary,
			owner: null,
			isSignedIn: false,
			specClass: 'stock',
			runToken: null
		});
		expect(outcome.rewards?.xpEarned).toBe(0);
		expect(outcome.rewards?.coinsEarned).toBe(0);
		expect(outcome.unlockedTrackName).toBeNull();
	});

	it('advances AI, timing, and standings on a KeyR reset tick instead of skipping the tick', () => {
		const dt = 1 / 60;
		const session = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'race', '#b92b27', {
			gridRivals: 1,
			laps: 1,
			aiDifficulty: 'club'
		});
		const input = createEmptyInputFrame();
		// Clear countdown
		while (session.countdownActive) session.step(dt, input);
		const aiBefore = session.aiSlots[0].vehicle.x;
		const zBefore = session.aiSlots[0].vehicle.z;
		const elapsedBefore = session.raceElapsedTime;

		input.resetPressed = true;
		session.step(dt, input);
		expect(session.raceElapsedTime).toBeGreaterThan(elapsedBefore);
		expect(
			Math.hypot(session.aiSlots[0].vehicle.x - aiBefore, session.aiSlots[0].vehicle.z - zBefore)
		).toBeGreaterThan(0);
	});

	it('invalidates Time Trial lap on rewind and detects wrong-way driving', () => {
		const dt = 1 / 60;
		const session = new RaceSession(CLUB_CIRCUIT, DEFAULT_VEHICLE_TUNING, 'time-trial');
		const input = createEmptyInputFrame();
		input.throttle = 1;
		for (let i = 0; i < 40; i += 1) session.step(dt, input);
		expect(session.lapInvalidated).toBe(false);
		expect(session.wrongWay).toBe(false);

		input.rewindHeld = true;
		session.step(dt, input);
		expect(session.lapInvalidated).toBe(true);

		input.rewindHeld = false;
		session.vehicle.yaw += Math.PI;
		session.vehicle.vx = -session.vehicle.vx;
		session.vehicle.vz = -session.vehicle.vz;
		session.step(dt, input);
		expect(session.wrongWay).toBe(true);
	});
});
