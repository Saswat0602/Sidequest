import { afterEach, describe, expect, it } from 'vitest';
import {
	DEFAULT_RUN_TTL_MS,
	clearConsumedRunsForTest,
	consumeRunToken,
	issueRunToken,
	verifyRunToken
} from '#lib/server/games/anti-cheat.js';
import type { RunTokenRepository } from '#lib/server/repositories/types.js';

const SECRET = 'unit-test-run-token-secret-1234567890';

describe('Signed Run-Session Anti-Cheat', () => {
	afterEach(() => {
		clearConsumedRunsForTest();
	});

	it('accepts a valid run token once elapsed time meets the physical minimum', () => {
		const started = 1_700_000_000_000;
		const token = issueRunToken('user-1', 'kerb-racing', SECRET, started);

		const res = verifyRunToken(token, 'user-1', 'kerb-racing', SECRET, 12_000, {
			nowMs: started + 12_500
		});
		expect(res.ok).toBe(true);
		if (res.ok) {
			expect(res.claims.userId).toBe('user-1');
			expect(res.claims.gameSlug).toBe('kerb-racing');
		}
	});

	it('rejects runs completed faster than physical minimum duration', () => {
		const started = 1_700_000_000_000;
		const token = issueRunToken('user-1', 'kerb-racing', SECRET, started);

		const res = verifyRunToken(token, 'user-1', 'kerb-racing', SECRET, 12_000, {
			nowMs: started + 3_500
		});
		expect(res.ok).toBe(false);
		if (!res.ok) {
			expect(res.reason).toContain('minimum duration');
		}
	});

	it('rejects cross-user, cross-game, expired, tampered, and replayed tokens', () => {
		const started = 1_700_000_000_000;
		const token = issueRunToken('user-1', 'kerb-racing', SECRET, started, 30_000);

		expect(
			verifyRunToken(token, 'other-user', 'kerb-racing', SECRET, 1_000, {
				nowMs: started + 5_000,
				consume: false
			}).ok
		).toBe(false);

		expect(
			verifyRunToken(token, 'user-1', 'neon-dash', SECRET, 1_000, {
				nowMs: started + 5_000,
				consume: false
			}).ok
		).toBe(false);

		expect(
			verifyRunToken(token, 'user-1', 'kerb-racing', SECRET, 1_000, {
				nowMs: started + 60_000,
				consume: false
			}).ok
		).toBe(false);

		expect(
			verifyRunToken(`${token}tampered`, 'user-1', 'kerb-racing', SECRET, 1_000, {
				nowMs: started + 5_000,
				consume: false
			}).ok
		).toBe(false);

		expect(
			verifyRunToken(token, 'user-1', 'kerb-racing', SECRET, 1_000, {
				nowMs: started + 5_000
			}).ok
		).toBe(true);
		// Second use of the same runId must fail
		expect(
			verifyRunToken(token, 'user-1', 'kerb-racing', SECRET, 1_000, {
				nowMs: started + 6_000
			}).ok
		).toBe(false);
	});

	it('enforces 30-minute default TTL, boardKey binding, and persistent RunTokenRepository replay protection', async () => {
		expect(DEFAULT_RUN_TTL_MS).toBe(30 * 60 * 1000);

		const started = 1_700_000_000_000;
		const boundToken = issueRunToken(
			'user-1',
			'kerb-racing',
			SECRET,
			started,
			undefined,
			'club-circuit:time-trial'
		);

		const wrongBoard = verifyRunToken(boundToken, 'user-1', 'kerb-racing', SECRET, 1_000, {
			nowMs: started + 5_000,
			consume: false,
			expectedBoardKey: 'kerbstone-gp:time-trial'
		});
		expect(wrongBoard.ok).toBe(false);

		const verified = verifyRunToken(boundToken, 'user-1', 'kerb-racing', SECRET, 1_000, {
			nowMs: started + 5_000,
			consume: false,
			expectedBoardKey: 'club-circuit:time-trial'
		});
		expect(verified.ok).toBe(true);
		if (!verified.ok) return;

		const seenRuns = new Set<string>();
		const runTokenRepo: RunTokenRepository = {
			consumeRunIdOnce: ({ runId }) => {
				if (seenRuns.has(runId)) return Promise.resolve(false);
				seenRuns.add(runId);
				return Promise.resolve(true);
			}
		};

		expect(await consumeRunToken(verified.claims, runTokenRepo)).toBe(true);
		clearConsumedRunsForTest();
		expect(await consumeRunToken(verified.claims, runTokenRepo)).toBe(false);
	});
});
