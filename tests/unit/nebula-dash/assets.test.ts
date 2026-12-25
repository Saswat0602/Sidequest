import { describe, expect, it } from 'vitest';
import { NEBULA_SHIP_SVGS } from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';
import { applyShipSkin, SHIP_SKIN_ORDER } from '#lib/games/nebula-dash/renderer/assets/skins.js';

function assertCleanSvgVault(map: Readonly<Record<string, { w: number; h: number; svg: string }>>) {
	const seenIds = new Set<string>();
	for (const [key, entry] of Object.entries(map)) {
		expect(entry.w, `${key} width`).toBeGreaterThan(0);
		expect(entry.h, `${key} height`).toBeGreaterThan(0);
		expect(entry.svg, `${key} viewBox`).toContain('viewBox="0 0 ');
		expect(entry.svg, `${key} no filter`).not.toContain('<filter');
		expect(entry.svg, `${key} no blur`).not.toContain('feGaussianBlur');
		expect(entry.svg, `${key} no script`).not.toContain('<script');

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
	it('ships 9 sanitized player & wingman SVGs with unique gradient IDs and runtime skin swaps', () => {
		expect(Object.keys(NEBULA_SHIP_SVGS)).toHaveLength(9);
		assertCleanSvgVault(NEBULA_SHIP_SVGS);

		const viper = NEBULA_SHIP_SVGS.player_mk1_viper.svg;
		for (const skin of SHIP_SKIN_ORDER) {
			const swapped = applyShipSkin(viper, skin);
			expect(swapped).not.toContain('<filter');
			expect(swapped).toContain('viewBox=');
			if (skin === 'factory') {
				expect(swapped).toBe(viper);
			}
		}
		expect(applyShipSkin(viper, 'crimson')).not.toBe(viper);
	});
});
