import { describe, expect, it } from 'vitest';
import { KerbRunTokenCoordinator } from '#lib/games/kerb-racing/game/run-tokens.js';
import { createKerbScoreSubmission } from '#lib/games/kerb-racing/progression/storage.js';

describe('KerbRunTokenCoordinator and reverse direction submission', () => {
	it('preserves dedicated finishToken when final lap consumes lapToken synchronously', async () => {
		let seq = 0;
		const coordinator = new KerbRunTokenCoordinator({
			isMounted: () => true,
			getContextKey: () => 'user-1:club-circuit:race',
			requestToken: () => Promise.resolve(`tok-${++seq}`)
		});

		coordinator.issueForSession('club-circuit:race', true);
		await Promise.resolve();
		await Promise.resolve();

		// Lap 1 completes (non-final): consumes lapToken and refreshes for Lap 2 without touching finishToken
		const lap1 = coordinator.consumeLapToken('club-circuit:race', true);
		expect(lap1).toBe('tok-1');
		await Promise.resolve();
		await Promise.resolve();

		// Final lap completes synchronously followed by race-finish
		const finalLap = coordinator.consumeLapToken('club-circuit:race', false);
		const finishToken = coordinator.consumeFinishToken();
		expect(finalLap).toBe('tok-3');
		expect(finishToken).toBe('tok-2');
		expect(finalLap).not.toBe(finishToken);
		expect(coordinator.consumeFinishToken()).toBeNull();
	});

	it('discards stale async run tokens after session invalidation or context change', async () => {
		const deferred: { resolve?: (value: string | null) => void } = {};
		const coordinator = new KerbRunTokenCoordinator({
			isMounted: () => true,
			getContextKey: () => 'user-1:club-circuit:race',
			requestToken: () =>
				new Promise<string | null>((resolve) => {
					deferred.resolve = resolve;
				})
		});

		coordinator.issueForSession('club-circuit:race', true);
		coordinator.invalidate();
		deferred.resolve?.('stale-token');
		await Promise.resolve();
		await Promise.resolve();

		expect(coordinator.consumeLapToken('club-circuit:race', false)).toBeNull();
		expect(coordinator.consumeFinishToken()).toBeNull();
	});

	it('encodes track direction (forward/reverse) inside score submission metadata', () => {
		const forward = createKerbScoreSubmission({
			trackId: 'club-circuit',
			mode: 'race',
			carId: 'gt3',
			liveryId: 'crimson',
			handling: 'sport',
			lapTimeSeconds: 29.5
		});
		expect(forward.meta?.direction).toBe('forward');
		expect(forward.direction).toBe('asc');

		const reverse = createKerbScoreSubmission({
			trackId: 'club-circuit',
			mode: 'time-trial',
			trackDirection: 'reverse',
			carId: 'gt3',
			liveryId: 'cobalt',
			handling: 'pro',
			lapTimeSeconds: 30.1
		});
		expect(reverse.meta?.direction).toBe('reverse');
		expect(reverse.direction).toBe('asc');
	});
});
