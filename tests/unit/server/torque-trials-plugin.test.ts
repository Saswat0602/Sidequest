import { describe, expect, it } from 'vitest';
import { torqueTrialsServerPlugin } from '#lib/server/games/torque-trials-plugin.js';

describe('torqueTrialsServerPlugin anti-cheat validation', () => {
	it('accepts valid campaign & endless runs and rejects impossible speeds or short durations', () => {
		const okCamp = torqueTrialsServerPlugin.validateScore({
			boardKey: 'campaign',
			value: 34_200,
			meta: { stage: 2, stars: 3, flips: 2, durationMs: 14_000, vehicle: 'buggy_mk1' }
		});
		expect(okCamp?.meta.stars).toBe(3);

		const okEnd = torqueTrialsServerPlugin.validateScore({
			boardKey: 'endless',
			value: 260,
			meta: { stage: 1, flips: 3, durationMs: 12_000, vehicle: 'apex_rally' }
		});
		expect(okEnd?.value).toBe(260);

		expect(
			torqueTrialsServerPlugin.validateScore({
				boardKey: 'bad',
				value: 100
			})
		).toBeNull();

		// Impossible distance in 3 seconds
		expect(
			torqueTrialsServerPlugin.validateScore({
				boardKey: 'endless',
				value: 4_000,
				meta: { durationMs: 3_000 }
			})
		).toBeNull();

		// Too fast for stage 6
		expect(
			torqueTrialsServerPlugin.validateScore({
				boardKey: 'campaign',
				value: 20_000,
				meta: { stage: 6, stars: 2, durationMs: 1_000 }
			})
		).toBeNull();
	});
});
