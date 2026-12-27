import type { ThemePalette, WorldDef } from '#lib/games/space-waves/game/types.js';
import type { DashboardThemeId } from '#lib/games/space-waves/progression/types.js';
import worldsRaw from '#lib/games/space-waves/levels/worlds.json';

export const SW_WORLDS = worldsRaw as readonly WorldDef[];

const WORLD_MAP = new Map<string, WorldDef>(SW_WORLDS.map((w) => [w.id, w]));

export const SW_DEFAULT_WORLD: WorldDef = SW_WORLDS[0];

/** Rich world-scoped geometric palettes matching Space Waves' hex-corridor identity. */
export const SW_EXTRA_PALETTES: Readonly<Record<string, ThemePalette>> = {
	'emerald-hex': {
		id: 'emerald-hex',
		bgTop: 0x0a2e16,
		bgBottom: 0x165b29,
		wallFill: 0x1c692d,
		wallStroke: 0x86efac,
		hazardFill: 0x071a0d,
		hazardGlow: 0x4ade80,
		accentColor: 0x4ade80,
		parallaxStyle: 'grid'
	},
	'slate-teal': {
		id: 'slate-teal',
		bgTop: 0x0b2628,
		bgBottom: 0x124246,
		wallFill: 0x0d2b2e,
		wallStroke: 0x5eead4,
		hazardFill: 0x081718,
		hazardGlow: 0x99f6e4,
		accentColor: 0x2dd4bf,
		parallaxStyle: 'stars'
	},
	'violet-void': {
		id: 'violet-void',
		bgTop: 0x180a2e,
		bgBottom: 0x2f1257,
		wallFill: 0x1d0f33,
		wallStroke: 0xd8b4fe,
		hazardFill: 0x09040f,
		hazardGlow: 0xc084fc,
		accentColor: 0xa855f7,
		parallaxStyle: 'void'
	}
};

export const SW_DASHBOARD_THEMES: ReadonlyArray<{
	readonly id: DashboardThemeId;
	readonly label: string;
	readonly palette: ThemePalette;
}> = [
	{ id: 'deep-space', label: 'Deep Space', palette: SW_WORLDS[0].theme },
	{ id: 'emerald-hex', label: 'Emerald Hex', palette: SW_EXTRA_PALETTES['emerald-hex'] },
	{ id: 'slate-teal', label: 'Slate Teal', palette: SW_EXTRA_PALETTES['slate-teal'] },
	{ id: 'lava-core', label: 'Lava Core', palette: SW_WORLDS[2].theme },
	{ id: 'violet-void', label: 'Violet Void', palette: SW_EXTRA_PALETTES['violet-void'] }
];

export function getDashboardPalette(themeId: DashboardThemeId): ThemePalette {
	return SW_DASHBOARD_THEMES.find((t) => t.id === themeId)?.palette ?? SW_DEFAULT_WORLD.theme;
}

export function getWorldDef(worldId: string): WorldDef {
	return WORLD_MAP.get(worldId) ?? SW_DEFAULT_WORLD;
}

export function getWorldTheme(worldId: string, overridePaletteId?: string): ThemePalette {
	if (overridePaletteId) {
		const extra = SW_EXTRA_PALETTES[overridePaletteId];
		if (extra) return extra;
		const worldMatch = SW_WORLDS.find((w) => w.theme.id === overridePaletteId);
		if (worldMatch) return worldMatch.theme;
	}
	return getWorldDef(worldId).theme;
}

export function hexToCss(hex: number): string {
	return `#${hex.toString(16).padStart(6, '0')}`;
}
