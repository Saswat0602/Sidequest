import { describe, expect, it } from 'vitest';
import { NEBULA_ENEMY_SVGS } from '#lib/games/nebula-dash/renderer/assets/enemies-svg.js';
import { NEBULA_PICKUP_SVGS } from '#lib/games/nebula-dash/renderer/assets/pickups-svg.js';
import { NEBULA_PROJECTILE_SVGS } from '#lib/games/nebula-dash/renderer/assets/projectiles-svg.js';
import { NEBULA_SHIP_SVGS } from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';
import { applyShipSkin, SHIP_SKIN_ORDER } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import { NEBULA_VFX_ENV_SVGS } from '#lib/games/nebula-dash/renderer/assets/vfx-env-svg.js';
import {
	COMBAT_EXTRA_SPRITES,
	CORE_MENU_SPRITES,
	createSpriteDataUri,
	NEBULA_SVG_DEFS
} from '#lib/games/nebula-dash/renderer/svg-defs.js';

function assertCleanSvgVault(
	map: Readonly<Record<string, { w: number; h: number; svg: string }>>,
	seenIds: Set<string>
) {
	for (const [key, entry] of Object.entries(map)) {
		expect(entry.w, `${key} width`).toBeGreaterThan(0);
		expect(entry.h, `${key} height`).toBeGreaterThan(0);
		expect(entry.svg, `${key} viewBox`).toContain('viewBox="0 0 ');
		expect(entry.svg, `${key} no filter`).not.toContain('<filter');
		expect(entry.svg, `${key} no blur`).not.toContain('feGaussianBlur');
		expect(entry.svg, `${key} no script`).not.toContain('<script');
		expect(entry.svg, `${key} no Orbitron font`).not.toContain('Orbitron');
		expect(entry.svg, `${key} no text node`).not.toContain('<text');

		const localIds = new Set<string>();
		for (const m of entry.svg.matchAll(/\bid="([^"]+)"/g)) {
			const id = m[1];
			expect(id.startsWith('nd_'), `${key} prefixed id ${id}`).toBe(true);
			expect(seenIds.has(id), `${key} duplicate global id ${id}`).toBe(false);
			seenIds.add(id);
			localIds.add(id);
		}
		for (const m of entry.svg.matchAll(/url\(#([^)]+)\)/g)) {
			expect(localIds.has(m[1]), `${key} dangling url(#${m[1]})`).toBe(true);
		}
	}
}

describe('nebula-dash curated SVG asset vault', () => {
	it('ships all 68 unique sanitized Kit3 SVGs with zero duplicate gradient IDs', () => {
		const seenIds = new Set<string>();
		expect(Object.keys(NEBULA_SHIP_SVGS)).toHaveLength(9);
		expect(Object.keys(NEBULA_ENEMY_SVGS)).toHaveLength(12);
		expect(Object.keys(NEBULA_PICKUP_SVGS)).toHaveLength(12);
		expect(Object.keys(NEBULA_PROJECTILE_SVGS)).toHaveLength(16);
		expect(Object.keys(NEBULA_VFX_ENV_SVGS)).toHaveLength(19);

		assertCleanSvgVault(NEBULA_SHIP_SVGS, seenIds);
		assertCleanSvgVault(NEBULA_ENEMY_SVGS, seenIds);
		assertCleanSvgVault(NEBULA_PICKUP_SVGS, seenIds);
		assertCleanSvgVault(NEBULA_PROJECTILE_SVGS, seenIds);
		assertCleanSvgVault(NEBULA_VFX_ENV_SVGS, seenIds);
		expect(CORE_MENU_SPRITES.length + COMBAT_EXTRA_SPRITES.length).toBe(
			Object.keys(NEBULA_SVG_DEFS).length
		);
	});

	it('applies runtime non-neon skin swaps without duplicating SVGs or adding filters', () => {
		const viper = NEBULA_SHIP_SVGS.player_mk1_viper.svg;
		for (const skin of SHIP_SKIN_ORDER) {
			const swapped = applyShipSkin(viper, skin);
			expect(swapped).not.toContain('<filter');
			expect(swapped).toContain('viewBox=');
			if (skin === 'factory') expect(swapped).toBe(viper);
		}
		expect(applyShipSkin(viper, 'crimson')).not.toBe(viper);
		expect(createSpriteDataUri('player_mk1_viper', 'emerald')).toContain('data:image/svg+xml');
	});
});
