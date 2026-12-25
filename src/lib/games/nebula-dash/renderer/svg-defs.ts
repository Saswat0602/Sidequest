import type { SpriteKey } from '#lib/games/nebula-dash/game/types.js';
import { NEBULA_ENEMY_SVGS } from '#lib/games/nebula-dash/renderer/assets/enemies-svg.js';
import { NEBULA_PICKUP_SVGS } from '#lib/games/nebula-dash/renderer/assets/pickups-svg.js';
import { NEBULA_PROJECTILE_SVGS } from '#lib/games/nebula-dash/renderer/assets/projectiles-svg.js';
import {
	NEBULA_SHIP_SVGS,
	type RawSvgEntry
} from '#lib/games/nebula-dash/renderer/assets/ships-svg.js';
import { applyShipSkin, type ShipSkinId } from '#lib/games/nebula-dash/renderer/assets/skins.js';
import { NEBULA_VFX_ENV_SVGS } from '#lib/games/nebula-dash/renderer/assets/vfx-env-svg.js';

export type SvgSpriteDef = RawSvgEntry;

const PLAYER_SPRITE_KEYS: ReadonlySet<SpriteKey> = new Set<SpriteKey>([
	'player_valkyrie',
	'player_titan',
	'player_spectre',
	'player_mk1_viper',
	'player_mk2_falcon',
	'player_mk3_striker',
	'player_mk4_phantom',
	'player_mk5_aegis',
	'player_mk6_seraphim',
	'player_mk7_chronos',
	'player_mk8_valkyrie'
]);

/**
 * Full 72-key Nebula Dash sprite registry (68 unique Kit3 SVGs + 2 retained pickup SVGs
 * + legacy aliases keeping existing saves and tests intact).
 */
export const NEBULA_SVG_DEFS: Readonly<Record<SpriteKey, SvgSpriteDef>> = {
	...NEBULA_SHIP_SVGS,
	player_valkyrie: NEBULA_SHIP_SVGS.player_mk1_viper,
	player_titan: NEBULA_SHIP_SVGS.player_mk5_aegis,
	player_spectre: NEBULA_SHIP_SVGS.player_mk4_phantom,
	...NEBULA_ENEMY_SVGS,
	enemy_swarmer: NEBULA_ENEMY_SVGS.enemy_dart,
	...NEBULA_PICKUP_SVGS,
	...NEBULA_PROJECTILE_SVGS,
	...NEBULA_VFX_ENV_SVGS
};

/** Immediate menu/starter keys baked before first frame to avoid mobile INP hitch. */
export const CORE_MENU_SPRITES: readonly SpriteKey[] = [
	'player_valkyrie',
	'player_titan',
	'player_spectre',
	'player_mk1_viper',
	'ally_wingman',
	'enemy_scout',
	'enemy_dart',
	'enemy_swarmer',
	'enemy_interceptor',
	'enemy_gunship',
	'enemy_sniper',
	'enemy_sentinel',
	'enemy_minelayer',
	'enemy_carrier',
	'pu_overdrive',
	'pu_beam',
	'pu_shield',
	'pu_wingmen',
	'pu_chrono',
	'pu_repair',
	'pu_star_crystal',
	'pu_weapon_power',
	'pu_mega_nuke',
	'pu_magnet',
	'pu_spread_shot',
	'pu_missile_pod',
	'wpn_vulcan_bolt',
	'wpn_enemy_orb',
	'wpn_enemy_needle'
];

export const COMBAT_EXTRA_SPRITES: readonly SpriteKey[] = (
	Object.keys(NEBULA_SVG_DEFS) as SpriteKey[]
).filter((key) => !CORE_MENU_SPRITES.includes(key));

export function isPlayerSpriteKey(key: SpriteKey): boolean {
	return PLAYER_SPRITE_KEYS.has(key);
}

export function createSpriteDataUri(key: SpriteKey, skinId: ShipSkinId = 'factory'): string {
	const raw = NEBULA_SVG_DEFS[key].svg;
	const styled = isPlayerSpriteKey(key) && skinId !== 'factory' ? applyShipSkin(raw, skinId) : raw;
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(styled)}`;
}
