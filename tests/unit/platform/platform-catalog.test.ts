import { describe, expect, it } from 'vitest';
import {
	GAME_ACCENT_PRESETS,
	GAME_CATALOG,
	getGameBySlug,
	getLeaderboardGames,
	isGameAvailableInCatalog
} from '#lib/platform/game-catalog.js';
import {
	readRawStorage,
	writeRawStorage,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';
import { loadThemeMode, parseThemeMode, saveThemeMode } from '#lib/platform/theme.js';

describe('Platform game catalog, theme & storage helpers', () => {
	it('registers playable games with distinct accent themes, valid slugs, and routes', () => {
		expect(GAME_CATALOG.length).toBeGreaterThanOrEqual(1);
		const kerb = getGameBySlug('kerb-racing');
		expect(kerb).not.toBeNull();
		expect(kerb?.status).toBe('playable');
		expect(kerb?.enabled).toBe(true);
		expect(kerb?.version).toMatch(/^\d+\.\d+\.\d+$/);
		expect(kerb?.engine).toBe('three');
		expect(kerb?.thumbnailSrc).toBe('/thumbnails/kerb-racing.webp');
		expect(kerb?.route).toBe('/games/kerb-racing');
		expect(kerb?.theme.accent).toBe(GAME_ACCENT_PRESETS.crimson.accent);
		expect(getGameBySlug('unknown-game')).toBeNull();
		expect(isGameAvailableInCatalog(kerb)).toBe(true);
		expect(kerb ? isGameAvailableInCatalog({ ...kerb, status: 'coming-soon' }) : false).toBe(false);
		expect(kerb ? isGameAvailableInCatalog({ ...kerb, enabled: false }) : false).toBe(false);
		expect(getLeaderboardGames().map((g) => g.slug)).toEqual([
			'kerb-racing',
			'neon-dash',
			'skyhook',
			'pacman',
			'shooter',
			'nebula-dash',
			'space-waves',
			'stack-tower',
			'ricochet-breaker',
			'flip-slice',
			'torque-trials',
			'midnight-apex'
		]);

		const accents = new Set(Object.values(GAME_ACCENT_PRESETS).map((p) => p.accent));
		expect(accents.size).toBe(Object.keys(GAME_ACCENT_PRESETS).length);

		const shooter = getGameBySlug('shooter');
		expect(shooter).not.toBeNull();
		expect(shooter?.engine).toBe('pixi');
		expect(shooter?.audioPack).toBe('shooter');
		expect(shooter?.thumbnailSrc).toBe('/thumbnails/shooter.webp');
		expect(shooter?.ogImage).toBe('/og/shooter.png');
		expect(shooter?.theme.accent).toBe(GAME_ACCENT_PRESETS.gunmetal.accent);
		expect(shooter?.leaderboard?.primaryOptions.map((o) => o.id)).toEqual([
			'warehouse',
			'foundry',
			'reactor',
			'courtyard'
		]);

		const nebula = getGameBySlug('nebula-dash');
		expect(nebula).not.toBeNull();
		expect(nebula?.engine).toBe('pixi');
		expect(nebula?.status).toBe('playable');
		expect(nebula?.audioPack).toBe('nebula-dash');
		expect(nebula?.thumbnailSrc).toBe('/thumbnails/nebula-dash.webp');
		expect(nebula?.ogImage).toBe('/og/nebula-dash.png');
		expect(nebula?.theme.accent).toBe(GAME_ACCENT_PRESETS.teal.accent);
		expect(nebula?.leaderboard?.primaryOptions.map((o) => o.id)).toEqual([
			'veteran',
			'ace',
			'nightmare',
			'boss-rush'
		]);

		const skyhook = getGameBySlug('skyhook');
		expect(skyhook).not.toBeNull();
		expect(skyhook?.engine).toBe('pixi-rapier2d');
		expect(skyhook?.leaderboard?.primaryOptions.map((o) => o.id)).toEqual([
			'windmill-span',
			'clockwork-viaduct',
			'summit-relay',
			'breeze-canyon',
			'pendulum-foundry',
			'spire-gauntlet',
			'monsoon-relay',
			'crane-yard',
			'frostline-chute',
			'pulse-conduit',
			'zero-g-causeway',
			'apex-citadel'
		]);
	});

	it('persists and recovers Day / Night theme modes safely', () => {
		const store = new Map<string, string>();
		const memStorage: StorageLike = {
			getItem: (k) => store.get(k) ?? null,
			setItem: (k, v) => {
				store.set(k, v);
			}
		};

		expect(parseThemeMode(null)).toBe('night');
		expect(parseThemeMode('invalid')).toBe('night');
		expect(parseThemeMode('"day"')).toBe('day');
		expect(loadThemeMode(memStorage)).toBe('night');

		saveThemeMode('day', memStorage);
		expect(loadThemeMode(memStorage)).toBe('day');
	});

	it('handles storage read/write and thrown storage exceptions safely', () => {
		const failingStorage: StorageLike = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('quota exceeded');
			}
		};

		expect(readRawStorage('k', failingStorage)).toBeNull();
		expect(() => writeRawStorage('k', { ok: true }, failingStorage)).not.toThrow();

		const store = new Map<string, string>();
		const memStorage: StorageLike = {
			getItem: (k) => store.get(k) ?? null,
			setItem: (k, v) => {
				store.set(k, v);
			}
		};
		writeRawStorage('test_key', { count: 3 }, memStorage);
		expect(readRawStorage('test_key', memStorage)).toBe('{"count":3}');
	});
});
