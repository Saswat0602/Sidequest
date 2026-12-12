import { describe, expect, it } from 'vitest';
import {
	MAX_RECENT_WIN_IDS,
	PONG_SAVE_SCHEMA_VERSION,
	mergeSave,
	parseSave,
	recordSoloWin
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
});
