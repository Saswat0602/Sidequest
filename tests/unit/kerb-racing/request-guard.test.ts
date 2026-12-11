import { describe, expect, it } from 'vitest';
import { AsyncRequestGuard } from '#lib/games/kerb-racing/game/request-guard.js';

describe('AsyncRequestGuard for Kerb token and ghost fetches', () => {
	it('ignores out-of-order token or ghost resolutions after track, mode, or restart changes', async () => {
		const tokenGuard = new AsyncRequestGuard<string>();
		const firstTicket = tokenGuard.begin('user-1:club-circuit:time-trial');
		const secondTicket = tokenGuard.begin('user-1:azure-bay:time-trial');

		await Promise.resolve();
		expect(tokenGuard.isCurrent(firstTicket, 'user-1:azure-bay:time-trial')).toBe(false);
		expect(tokenGuard.isCurrent(firstTicket, 'user-1:club-circuit:time-trial')).toBe(false);
		expect(tokenGuard.isCurrent(secondTicket, 'user-1:azure-bay:time-trial')).toBe(true);

		tokenGuard.invalidate();
		expect(tokenGuard.isCurrent(secondTicket, 'user-1:azure-bay:time-trial')).toBe(false);
	});
});
