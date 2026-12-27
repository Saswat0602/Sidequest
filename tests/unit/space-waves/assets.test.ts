import { describe, expect, it } from 'vitest';
import { SW_ARROW_CATALOG } from '#lib/games/space-waves/progression/economy.js';
import {
	createSwSpriteDataUri,
	SW_GAMEPLAY_SPRITE_KEYS,
	SW_SVG_DEFS,
	type SwSpriteKey
} from '#lib/games/space-waves/renderer/svg-defs.js';

const ALL_KEYS = Object.keys(SW_SVG_DEFS) as SwSpriteKey[];

describe('Space Waves SVG asset hygiene', () => {
	it('contains all expected arrow, hazard, FX, and UI keys', () => {
		expect(ALL_KEYS.length).toBeGreaterThanOrEqual(56);
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('arrow_classic');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('arrow_spinner');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('obs_saw_gear');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('obs_spike_cluster');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('obs_orb_mine');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('obs_star_coin');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('obs_diamond');
		expect(SW_GAMEPLAY_SPRITE_KEYS).toContain('fx_glow_radial');
		expect(ALL_KEYS).toContain('ui_home');
		expect(ALL_KEYS).toContain('ui_pause');
		expect(ALL_KEYS).toContain('ui_play');
		expect(ALL_KEYS).toContain('ui_restart');
		expect(ALL_KEYS).toContain('ui_settings');
		expect(ALL_KEYS).toContain('ui_sound_off');
		expect(ALL_KEYS).toContain('ui_sound_on');
		expect(ALL_KEYS).toContain('ui_back_arrow');
		expect(ALL_KEYS).toContain('ui_check_equipped');
	});

	it('maps all 18 catalog arrows to 18 unique spriteKeys', () => {
		expect(SW_ARROW_CATALOG.length).toBe(18);
		const keys = new Set(SW_ARROW_CATALOG.map((item) => item.spriteKey));
		expect(keys.size).toBe(18);
		for (const item of SW_ARROW_CATALOG) {
			expect(SW_SVG_DEFS[item.spriteKey]).toBeDefined();
		}
	});

	it('has zero <filter>, <text>, font-family, or external URLs', () => {
		for (const key of ALL_KEYS) {
			const svg = SW_SVG_DEFS[key];
			expect(svg, `${key} should start with <svg`).toMatch(/^<svg\s+xmlns=/);
			expect(svg, `${key} should end with </svg>`).toMatch(/<\/svg>$/);
			expect(svg, `${key} must not contain <filter>`).not.toMatch(/<filter\b/i);
			expect(svg, `${key} must not contain <text>`).not.toMatch(/<text\b/i);
			expect(svg, `${key} must not declare font-family`).not.toMatch(/font-family/i);
			expect(svg, `${key} must not reference external fonts/URLs`).not.toMatch(
				/https?:\/\/(?!www\.w3\.org\/2000\/svg)/i
			);
			expect(svg, `${key} must not embed <script>`).not.toMatch(/<script\b/i);
		}
	});

	it('uses globally unique sw- prefixed internal IDs with valid url(#...) refs', () => {
		const seenIds = new Set<string>();
		for (const key of ALL_KEYS) {
			const svg = SW_SVG_DEFS[key];
			const localIds = new Set<string>();
			for (const match of svg.matchAll(/\bid="([^"]+)"/g)) {
				const id = match[1];
				expect(id, `${key} id "${id}" must be sw- prefixed`).toMatch(/^sw-/);
				expect(seenIds.has(id), `duplicate SVG id "${id}" in ${key}`).toBe(false);
				seenIds.add(id);
				localIds.add(id);
			}
			for (const match of svg.matchAll(/url\(#([^)]+)\)/g)) {
				const ref = match[1];
				expect(localIds.has(ref), `${key} references missing id "#${ref}"`).toBe(true);
			}
		}
	});

	it('caches encoded data URIs consistently', () => {
		const first = createSwSpriteDataUri('arrow_classic');
		const second = createSwSpriteDataUri('arrow_classic');
		expect(first).toBe(second);
		expect(first.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
	});
});
