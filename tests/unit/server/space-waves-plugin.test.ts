import { describe, expect, it } from 'vitest';
import {
	mergeSpaceWavesSaves,
	parseSpaceWavesSave
} from '#lib/games/space-waves/progression/save.js';
import { spaceWavesServerPlugin } from '#lib/server/games/space-waves-plugin.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

describe('Space Waves Save & Server Anti-Cheat Plugin', () => {
	it('recovers cleanly from malformed/corrupted save payloads', () => {
		const fallback = parseSpaceWavesSave('corrupted-string');
		expect(fallback.schemaVersion).toBe(1);
		expect(fallback.diamonds).toBe(0);
		expect(fallback.unlockedWorlds).toContain('world1');
		expect(fallback.ownedSkins.arrows).toEqual(['classic']);

		const sanitized = parseSpaceWavesSave({
			diamonds: Number.NaN,
			endlessBestMeters: -50,
			classicBestPct: { 'w1-01': 150, 'bad id!': 50 },
			ownedSkins: { arrows: ['classic', 'hacked_ship'] },
			equipped: { arrow: 'hacked_ship' },
			lastDailySpinUtcDay: 'not-a-date'
		});
		expect(sanitized.diamonds).toBe(0);
		expect(sanitized.endlessBestMeters).toBe(0);
		expect(sanitized.classicBestPct['w1-01']).toBe(100);
		expect(sanitized.classicBestPct['bad id!']).toBeUndefined();
		expect(sanitized.ownedSkins.arrows).toEqual(['classic']);
		expect(sanitized.equipped.arrow).toBe('classic');
		expect(sanitized.lastDailySpinUtcDay).toBeNull();
	});

	it('merges progress monotonically across local and cloud saves', () => {
		const local = parseSpaceWavesSave({
			diamonds: 400,
			endlessBestMeters: 180,
			classicBestPct: { 'w1-01': 100 },
			classicCleanClear: { 'w1-01': true },
			unlockedWorlds: ['world1', 'world2', 'world3', 'special']
		});
		const cloud = parseSpaceWavesSave({
			diamonds: 650,
			endlessBestMeters: 90,
			classicBestPct: { 'w1-01': 65, 'w1-02': 80 }
		});
		const merged = mergeSpaceWavesSaves(local, cloud);
		expect(merged.diamonds).toBe(650);
		expect(merged.endlessBestMeters).toBe(180);
		expect(merged.classicBestPct['w1-01']).toBe(100);
		expect(merged.classicBestPct['w1-02']).toBe(80);
		expect(merged.classicCleanClear['w1-01']).toBe(true);
		expect(merged.unlockedWorlds).toContain('special');
	});

	it('validates score bounds and rejects Practice or impossible submissions', () => {
		expect(
			spaceWavesServerPlugin.validateScore({ boardKey: 'endless', value: 420 })?.formattedValue
		).toBe('420m');
		expect(spaceWavesServerPlugin.validateScore({ boardKey: 'endless', value: 999999 })).toBeNull();
		expect(
			spaceWavesServerPlugin.validateScore({
				boardKey: 'classic',
				value: 100,
				meta: { mode: 'practice', levelId: 'w1-01' }
			})
		).toBeNull();
		expect(spaceWavesServerPlugin.validateScore({ boardKey: 'classic', value: 101 })).toBeNull();
		expect(
			spaceWavesServerPlugin.validateScore({ boardKey: 'endless', value: Number.NaN })
		).toBeNull();
		expect(spaceWavesServerPlugin.validateScore({ boardKey: 'race', value: 1 })?.direction).toBe(
			'asc'
		);
		expect(spaceWavesServerPlugin.validateScore({ boardKey: 'race', value: 7 })).toBeNull();

		const endless = spaceWavesServerPlugin.validateScore({ boardKey: 'endless', value: 500 })!;
		expect(spaceWavesServerPlugin.getMinRunDurationMs?.(endless)).toBeGreaterThan(10000);
	});

	it('computes ranking contribution from valid scores', () => {
		const contrib = spaceWavesServerPlugin.computeRankingContribution([
			{ boardKey: 'endless', value: 400 } as GameScoreDoc,
			{ boardKey: 'classic', value: 100 } as GameScoreDoc,
			{ boardKey: 'race', value: 1 } as GameScoreDoc
		]);
		expect(contrib.arcadePoints).toBe(250);
		expect(contrib.raceWins).toBe(1);
	});
});
