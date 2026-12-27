import { describe, expect, it } from 'vitest';
import {
	countTotalStars,
	createDefaultTorqueSave,
	mergeTorqueSaves,
	parseTorqueSave
} from '#lib/games/torque-trials/progression/save.js';

describe('Torque Trials save schema and star-unlock progression', () => {
	it('recovers from corrupt saves and auto-unlocks vehicles when star thresholds are met', () => {
		expect(parseTorqueSave('bad')).toEqual(createDefaultTorqueSave());
		const parsed = parseTorqueSave({
			selectedVehicleId: 'crawler_titan',
			stageRecords: {
				tt_01_proving_grounds: { bestTimeSec: 12.2, stars: 3 },
				tt_02_timber_gorge: { bestTimeSec: 14.5, stars: 3 }
			}
		});
		expect(countTotalStars(parsed)).toBe(6);
		expect(parsed.unlockedVehicles).toContain('crawler_titan');
		expect(parsed.selectedVehicleId).toBe('crawler_titan');

		// Cannot equip locked rig without enough stars
		const locked = parseTorqueSave({ selectedVehicleId: 'monster_rig', stageRecords: {} });
		expect(locked.selectedVehicleId).toBe('buggy_mk1');
	});

	it('merges bestTimeSec (min), stars (max), and bestEndlessMeters monotonically', () => {
		const local = parseTorqueSave({
			bestEndlessMeters: 220,
			stageRecords: { tt_01_proving_grounds: { bestTimeSec: 15.0, stars: 2 } }
		});
		const cloud = parseTorqueSave({
			bestEndlessMeters: 180,
			stageRecords: { tt_01_proving_grounds: { bestTimeSec: 12.1, stars: 3 } }
		});
		const merged = mergeTorqueSaves(local, cloud);
		expect(merged.bestEndlessMeters).toBe(220);
		expect(merged.stageRecords.tt_01_proving_grounds?.bestTimeSec).toBe(12.1);
		expect(merged.stageRecords.tt_01_proving_grounds?.stars).toBe(3);
	});
});
