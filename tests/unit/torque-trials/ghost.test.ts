import { afterEach, describe, expect, it } from 'vitest';
import {
	clearGuestTorqueGhosts,
	loadTorqueGhost,
	parseGuestGhost,
	saveTorqueGhost,
	TORQUE_GHOST_SCHEMA_VERSION
} from '#lib/games/torque-trials/renderer/torque-ghost.js';

describe('Torque Trials owner-scoped ghost persistence', () => {
	afterEach(() => {
		clearGuestTorqueGhosts();
	});

	it('validates schemaVersion, stageId, and numeric finiteness cleanly', () => {
		expect(parseGuestGhost(null, 'tt_01_proving_grounds')).toBeNull();
		expect(
			parseGuestGhost(
				{ schemaVersion: 99, stageId: 'tt_01_proving_grounds', samples: [1, 2, 3] },
				'tt_01_proving_grounds'
			)
		).toBeNull();
		expect(
			parseGuestGhost(
				{
					schemaVersion: TORQUE_GHOST_SCHEMA_VERSION,
					stageId: 'tt_01_proving_grounds',
					samples: [100, 350, Number.NaN]
				},
				'tt_01_proving_grounds'
			)
		).toBeNull();
		expect(
			parseGuestGhost(
				{
					schemaVersion: TORQUE_GHOST_SCHEMA_VERSION,
					stageId: 'tt_01_proving_grounds',
					samples: [100, 350, 0.1]
				},
				'tt_01_proving_grounds'
			)
		).toEqual([100, 350, 0.1]);
	});

	it('falls back safely in memory without storage and isolates owners', async () => {
		await saveTorqueGhost(null, 'tt_01_proving_grounds', 42.5, [140, 350, 0]);
		const guest = await loadTorqueGhost(null, 'tt_01_proving_grounds');
		expect(guest).toEqual([140, 350, 0]);

		const otherOwner = await loadTorqueGhost('user_abc', 'tt_01_proving_grounds');
		expect(otherOwner).toBeNull();
	});
});
