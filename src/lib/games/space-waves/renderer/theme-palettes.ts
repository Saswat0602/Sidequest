import type { ThemePalette, WorldDef } from '#lib/games/space-waves/game/types.js';
import worldsRaw from '#lib/games/space-waves/levels/worlds.json';

export const SW_WORLDS = worldsRaw as readonly WorldDef[];

const WORLD_MAP = new Map<string, WorldDef>(SW_WORLDS.map((w) => [w.id, w]));

export const SW_DEFAULT_WORLD: WorldDef = SW_WORLDS[0];

export function getWorldDef(worldId: string): WorldDef {
	return WORLD_MAP.get(worldId) ?? SW_DEFAULT_WORLD;
}

export function getWorldTheme(worldId: string): ThemePalette {
	return getWorldDef(worldId).theme;
}

export function hexToCss(hex: number): string {
	return `#${hex.toString(16).padStart(6, '0')}`;
}
