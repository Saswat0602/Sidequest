import { describe, expect, it } from 'vitest';
import {
	createDefaultStackTowerSave,
	extractStackTowerMetrics,
	mergeStackTowerSaves,
	parseStackTowerSave
} from '#lib/games/stack-tower/progression/save.js';

describe('Stack Tower 3D save descriptor', () => {
	it('recovers cleanly from corrupted or invalid payloads', () => {
		expect(parseStackTowerSave(null)).toEqual(createDefaultStackTowerSave());
		expect(parseStackTowerSave('broken')).toEqual(createDefaultStackTowerSave());
		const sanitized = parseStackTowerSave({
			bestHeightClassic: 99999,
			bestScoreClassic: -20,
			settings: { paletteId: 'invalid', shakeEnabled: false }
		});
		expect(sanitized.bestHeightClassic).toBe(2000);
		expect(sanitized.bestScoreClassic).toBe(0);
		expect(sanitized.settings.paletteId).toBe('dawn');
		expect(sanitized.settings.shakeEnabled).toBe(false);
	});

	it('merges personal bests and counters monotonically', () => {
		const local = {
			...createDefaultStackTowerSave(),
			bestHeightClassic: 28,
			bestScoreClassic: 900,
			bestHeightRush: 12,
			totalGames: 5,
			settings: { paletteId: 'harbor' as const, shakeEnabled: false }
		};
		const cloud = {
			...createDefaultStackTowerSave(),
			bestHeightClassic: 19,
			bestScoreClassic: 1200,
			bestHeightRush: 22,
			bestCombo: 9,
			totalGames: 8,
			settings: { paletteId: 'dawn' as const, shakeEnabled: true }
		};
		const merged = mergeStackTowerSaves(local, cloud);
		expect(merged.bestHeightClassic).toBe(28);
		expect(merged.bestScoreClassic).toBe(1200);
		expect(merged.bestHeightRush).toBe(22);
		expect(merged.bestCombo).toBe(9);
		expect(merged.totalGames).toBe(8);
		expect(merged.settings.paletteId).toBe('harbor');
		expect(extractStackTowerMetrics(merged).stars).toBe(2);
	});
});
