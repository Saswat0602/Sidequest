import { describe, expect, it } from 'vitest';
import {
	CUP_TIERS,
	DEFAULT_TABLE_THEME,
	MAX_RECENT_WIN_IDS,
	PONG_SAVE_SCHEMA_VERSION,
	TABLE_THEME_ORDER,
	mergeSave,
	parseSave,
	recordCupOutcome,
	recordSoloWin,
	resolveMatchSettings
} from '#lib/games/ping-pong/progression/state.js';

function hexId(index: number): string {
	return index.toString(16).padStart(32, '0');
}

describe('Ping Pong versioned save migration & bounded ring buffer', () => {
	it('migrates legacy unversioned winIds arrays cleanly and bounds storage well below 64 KB', () => {
		const legacyWinIds = Array.from({ length: 180 }, (_, idx) => hexId(idx + 1));
		const migrated = parseSave({
			mode: 'solo',
			ai: 'overlord',
			rules: 'classic',
			target: 11,
			muted: true,
			bestRally: 42,
			winIds: legacyWinIds
		});

		expect(migrated.schemaVersion).toBe(PONG_SAVE_SCHEMA_VERSION);
		expect(migrated.soloWins).toBe(180);
		expect(migrated.recentWinIds).toHaveLength(MAX_RECENT_WIN_IDS);
		expect(migrated.recentWinIds[0]).toBe(hexId(180 - MAX_RECENT_WIN_IDS + 1));
		expect(migrated.recentWinIds.at(-1)).toBe(hexId(180));
		expect(Buffer.byteLength(JSON.stringify(migrated), 'utf8')).toBeLessThan(4096);
	});

	it('rolls recentWinIds idempotently across 100+ wins and merges concurrent offline wins accurately', () => {
		let save = parseSave({});
		for (let i = 1; i <= 100; i += 1) {
			save = recordSoloWin(save, hexId(i), i);
		}
		expect(save.soloWins).toBe(100);
		expect(save.recentWinIds).toHaveLength(MAX_RECENT_WIN_IDS);

		// Re-recording an existing recent win ID is idempotent
		const deduped = recordSoloWin(save, hexId(99), 50);
		expect(deduped.soloWins).toBe(100);
		expect(deduped.bestRally).toBe(100);

		// Merging concurrent win on device A and device B preserves both
		const deviceA = recordSoloWin(save, hexId(101), 101);
		const deviceB = recordSoloWin(save, hexId(102), 105);
		const merged = mergeSave(deviceB, deviceA);
		expect(merged.soloWins).toBe(102);
		expect(merged.bestRally).toBe(105);
		expect(merged.recentWinIds).toHaveLength(MAX_RECENT_WIN_IDS);
		expect(merged.recentWinIds).toContain(hexId(101));
		expect(merged.recentWinIds).toContain(hexId(102));
	});

	it('defaults missing or invalid theme and cup fields cleanly without losing legacy stats', () => {
		const legacyWinIds = [hexId(1), hexId(2), hexId(3)];
		const parsedLegacy = parseSave({
			mode: 'solo',
			ai: 'pro',
			rules: 'overdrive',
			target: 7,
			bestRally: 29,
			soloWins: 12,
			recentWinIds: legacyWinIds
		});

		expect(parsedLegacy.theme).toBe(DEFAULT_TABLE_THEME);
		expect(parsedLegacy.theme).toBe('slate');
		expect(parsedLegacy.cupTier).toBe(0);
		expect(parsedLegacy.cupCompleted).toBe(false);
		expect(parsedLegacy.cupWins).toBe(0);
		expect(parsedLegacy.soloWins).toBe(12);
		expect(parsedLegacy.bestRally).toBe(29);
		expect(parsedLegacy.recentWinIds).toEqual(legacyWinIds);

		const invalidFields = parseSave({
			theme: 'neon-pink',
			cupTier: 99,
			cupCompleted: 'yes',
			cupWins: -4,
			soloWins: 5,
			bestRally: 18,
			winIds: [hexId(10)]
		});
		expect(invalidFields.theme).toBe(DEFAULT_TABLE_THEME);
		expect(invalidFields.cupTier).toBe(0);
		expect(invalidFields.cupCompleted).toBe(false);
		expect(invalidFields.cupWins).toBe(0);
		expect(invalidFields.soloWins).toBe(5);
		expect(invalidFields.bestRally).toBe(18);
		expect(invalidFields.recentWinIds).toEqual([hexId(10)]);
	});

	it.each(TABLE_THEME_ORDER)('parses and preserves table theme %s', (theme) => {
		const parsed = parseSave({ theme });
		expect(parsed.theme).toBe(theme);
	});
});

describe('Ping Pong Arcade Cup progression & merge invariants', () => {
	it('advances Cup tiers 0 -> 1 -> 2 -> Champion on wins and stays on tier on loss without mutating soloWins', () => {
		let save = recordSoloWin(parseSave({ bestRally: 5 }), hexId(1), 8);
		const initialWinIds = [...save.recentWinIds];

		// Loss on tier 0 stays on tier 0, cupCompleted stays false, bestRally updates only if exceeded
		const afterLossLower = recordCupOutcome(save, false, 0, 4);
		expect(afterLossLower).toBe(save);
		expect(afterLossLower.cupTier).toBe(0);
		expect(afterLossLower.cupCompleted).toBe(false);
		expect(afterLossLower.cupWins).toBe(0);

		const afterLossHigher = recordCupOutcome(save, false, 0, 12);
		expect(afterLossHigher.cupTier).toBe(0);
		expect(afterLossHigher.cupCompleted).toBe(false);
		expect(afterLossHigher.cupWins).toBe(0);
		expect(afterLossHigher.bestRally).toBe(12);
		expect(afterLossHigher.soloWins).toBe(1);
		expect(afterLossHigher.recentWinIds).toEqual(initialWinIds);

		// Tier 0 win -> Tier 1
		save = recordCupOutcome(afterLossHigher, true, 0, 14);
		expect(save.cupTier).toBe(1);
		expect(save.cupCompleted).toBe(false);
		expect(save.cupWins).toBe(0);
		expect(save.bestRally).toBe(14);
		expect(save.soloWins).toBe(1);
		expect(save.recentWinIds).toEqual(initialWinIds);

		// Loss on Tier 1 stays on Tier 1
		save = recordCupOutcome(save, false, 1, 9);
		expect(save.cupTier).toBe(1);
		expect(save.cupCompleted).toBe(false);
		expect(save.cupWins).toBe(0);

		// Tier 1 win -> Tier 2
		save = recordCupOutcome(save, true, 1, 16);
		expect(save.cupTier).toBe(2);
		expect(save.cupCompleted).toBe(false);
		expect(save.cupWins).toBe(0);

		// Tier 2 win -> Cup Champion (cupCompleted: true, cupWins: 1)
		save = recordCupOutcome(save, true, 2, 21);
		expect(save.cupTier).toBe(2);
		expect(save.cupCompleted).toBe(true);
		expect(save.cupWins).toBe(1);
		expect(save.bestRally).toBe(21);
		expect(save.soloWins).toBe(1);
		expect(save.recentWinIds).toEqual(initialWinIds);
	});

	it('preserves Cup progress invariants across mergeSave', () => {
		const lowerCupCount = parseSave({
			cupWins: 1,
			cupTier: 1,
			cupCompleted: false,
			soloWins: 3,
			bestRally: 15
		});
		const higherCupCount = parseSave({
			cupWins: 2,
			cupTier: 2,
			cupCompleted: true,
			soloWins: 2,
			bestRally: 12
		});

		const mergedPreferHigherWins = mergeSave(lowerCupCount, higherCupCount);
		expect(mergedPreferHigherWins.cupWins).toBe(2);
		expect(mergedPreferHigherWins.cupTier).toBe(2);
		expect(mergedPreferHigherWins.cupCompleted).toBe(true);
		expect(mergedPreferHigherWins.soloWins).toBe(3);
		expect(mergedPreferHigherWins.bestRally).toBe(15);

		const sameCupCountTier0 = parseSave({ cupWins: 1, cupTier: 0, cupCompleted: false });
		const sameCupCountTier2 = parseSave({ cupWins: 1, cupTier: 2, cupCompleted: false });
		const mergedSameCount = mergeSave(sameCupCountTier0, sameCupCountTier2);
		expect(mergedSameCount.cupWins).toBe(1);
		expect(mergedSameCount.cupTier).toBe(2);
		expect(mergedSameCount.cupCompleted).toBe(false);

		const completedIncoming = parseSave({ cupWins: 1, cupTier: 2, cupCompleted: true });
		const incompleteExisting = parseSave({ cupWins: 1, cupTier: 1, cupCompleted: false });
		const mergedCompleted = mergeSave(completedIncoming, incompleteExisting);
		expect(mergedCompleted.cupWins).toBe(1);
		expect(mergedCompleted.cupCompleted).toBe(true);
		expect(mergedCompleted.cupTier).toBe(2);
	});

	it('resolves Cup match settings to solo mode with tier difficulty', () => {
		const save = parseSave({ mode: 'duo', ai: 'rookie', theme: 'wood' });
		expect(CUP_TIERS).toEqual(['rookie', 'pro', 'overlord']);
		expect(resolveMatchSettings(save, 'cup', 0)).toMatchObject({
			mode: 'solo',
			ai: 'rookie',
			theme: 'wood'
		});
		expect(resolveMatchSettings(save, 'cup', 1)).toMatchObject({ mode: 'solo', ai: 'pro' });
		expect(resolveMatchSettings(save, 'cup', 2)).toMatchObject({ mode: 'solo', ai: 'overlord' });
		expect(resolveMatchSettings(save, 'duo', 2)).toMatchObject({ mode: 'duo', ai: 'rookie' });
	});
});
