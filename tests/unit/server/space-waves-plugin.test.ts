import { describe, expect, it } from 'vitest';
import {
	mergeSpaceWavesSaves,
	parseSpaceWavesSave
} from '#lib/games/space-waves/progression/save.js';
import {
	computeAndApplySpaceWavesRunReward,
	spaceWavesServerPlugin,
	validateSpaceWavesPurchase
} from '#lib/server/games/space-waves-plugin.js';
import type { GameScoreDoc } from '#lib/server/repositories/types.js';

describe('Space Waves Save & Server Anti-Cheat Plugin', () => {
	it('recovers cleanly from malformed/corrupted save payloads and migrates v1 -> v2', () => {
		const fallback = parseSpaceWavesSave('corrupted-string');
		expect(fallback.schemaVersion).toBe(2);
		expect(fallback.diamonds).toBe(0);
		expect(fallback.xp).toBe(0);
		expect(fallback.playerLevel).toBe(1);
		expect(fallback.raceDifficulty).toBe('easy');
		expect(fallback.unlockedWorlds).toContain('world1');
		expect(fallback.ownedSkins.arrows).toEqual(['classic']);

		const migrated = parseSpaceWavesSave({
			schemaVersion: 1,
			diamonds: 850,
			classicBestPct: { 'w1-01': 100 },
			classicCleanClear: { 'w1-01': true },
			endlessBestMeters: 120,
			unlockedWorlds: ['world1', 'world2', 'world3'],
			ownedSkins: { arrows: ['classic', 'cyber'], trails: ['solid'], colors: ['cyan'] },
			equipped: { arrow: 'cyber', trail: 'solid', color: 'cyan' },
			settings: { musicVol: 0.5, sfxVol: 0.9, reducedFlash: true }
		});
		expect(migrated.schemaVersion).toBe(2);
		expect(migrated.diamonds).toBe(850);
		expect(migrated.classicBestPct['w1-01']).toBe(100);
		expect(migrated.classicCleanClear['w1-01']).toBe(true);
		expect(migrated.endlessBestMeters).toBe(120);
		expect(migrated.ownedSkins.arrows).toContain('cyber');
		expect(migrated.settings.reducedFlash).toBe(true);
		expect(migrated.settings.screenShake).toBe(true);
		expect(migrated.settings.themeId).toBe('deep-space');

		const sanitized = parseSpaceWavesSave({
			diamonds: Number.NaN,
			xp: -10,
			endlessBestMeters: -50,
			classicBestPct: { 'w1-01': 150, 'bad id!': 50 },
			ownedSkins: { arrows: ['classic', 'hacked_ship'] },
			equipped: { arrow: 'hacked_ship' },
			lastDailySpinUtcDay: 'not-a-date'
		});
		expect(sanitized.diamonds).toBe(0);
		expect(sanitized.xp).toBe(0);
		expect(sanitized.playerLevel).toBe(1);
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

	it('rejects spoofed v2 payloads and enforces server-authoritative purchases & rewards', () => {
		expect(
			spaceWavesServerPlugin.validateState({ schemaVersion: 2, xp: -50, playerLevel: 1 })
		).toBeNull();
		expect(
			spaceWavesServerPlugin.validateState({ schemaVersion: 2, xp: 10, playerLevel: 20 })
		).toBeNull();
		expect(
			spaceWavesServerPlugin.validateState({ schemaVersion: 2, raceDifficulty: 'impossible' })
		).toBeNull();

		const base = parseSpaceWavesSave({ diamonds: 1000, xp: 0, playerLevel: 1 });
		// Unknown or level-only items rejected from diamond shop purchase
		expect(validateSpaceWavesPurchase(base, 'arrows', 'nonexistent')).toBeNull();
		expect(validateSpaceWavesPurchase(base, 'arrows', 'shuriken')).toBeNull();
		// Valid shop item deducts exact catalog price & rejects duplicate purchase
		const bought = validateSpaceWavesPurchase(base, 'arrows', 'cyber');
		expect(bought?.cost).toBe(500);
		expect(bought?.state.diamonds).toBe(500);
		expect(validateSpaceWavesPurchase(bought?.state, 'arrows', 'cyber')).toBeNull();

		// Practice runs strictly rejected from server rewards
		expect(
			computeAndApplySpaceWavesRunReward(base, {
				mode: 'practice',
				levelId: 'w1-01',
				difficulty: 'green',
				progressPct: 100,
				meters: 0,
				diamondsPicked: 2,
				won: true
			})
		).toBeNull();

		// Classic clean clear grants exact PB-delta + bonus + XP & levels up Pilot Lv.1 -> Lv.2
		const reward = computeAndApplySpaceWavesRunReward(base, {
			mode: 'classic',
			levelId: 'w1-01',
			difficulty: 'green',
			progressPct: 100,
			meters: 0,
			diamondsPicked: 1,
			starCoinsPicked: 1,
			won: true
		});
		expect(reward?.diamondsEarned).toBe(185);
		expect(reward?.xpGained).toBeGreaterThanOrEqual(120);
		expect(reward?.leveledUp).toBe(true);
		expect(reward?.state.ownedSkins.colors).toContain('cobalt');
	});
});
