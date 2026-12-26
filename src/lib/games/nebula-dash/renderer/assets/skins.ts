export type ShipSkinId = 'factory' | 'crimson' | 'emerald' | 'amber' | 'stealth';

export interface ShipSkinSpec {
	readonly id: ShipSkinId;
	readonly name: string;
	readonly accent: string;
	readonly minLevel: number;
	readonly coinCost: number;
	readonly swaps: Readonly<Record<string, string>>;
}

export const SHIP_SKIN_ORDER: readonly ShipSkinId[] = [
	'factory',
	'crimson',
	'emerald',
	'amber',
	'stealth'
];

/**
 * Runtime non-neon palette swaps applied before rasterizing the selected player ship SVG.
 * Zero duplicate SVG strings and zero `<filter>` GPU overhead.
 */
export const SHIP_SKINS: Readonly<Record<ShipSkinId, ShipSkinSpec>> = {
	factory: {
		id: 'factory',
		name: 'Factory Alloy',
		accent: '#68c3c9',
		minLevel: 1,
		coinCost: 0,
		swaps: {}
	},
	crimson: {
		id: 'crimson',
		name: 'Racing Crimson',
		accent: '#b92b27',
		minLevel: 2,
		coinCost: 320,
		swaps: {
			'#68c3c9': '#d66970',
			'#3a9aa1': '#b92b27',
			'#1c6d73': '#8f2220',
			'#5fb4ad': '#e3969b',
			'#9edbe0': '#f0cfd1',
			'#a98cc9': '#d66970',
			'#8465a8': '#b92b27',
			'#62b38a': '#c9433e'
		}
	},
	emerald: {
		id: 'emerald',
		name: 'Squadron Sage',
		accent: '#1f6e4a',
		minLevel: 4,
		coinCost: 620,
		swaps: {
			'#68c3c9': '#62b38a',
			'#3a9aa1': '#3d8f66',
			'#1c6d73': '#296e4c',
			'#5fb4ad': '#62b38a',
			'#9edbe0': '#9ed8ba',
			'#d66970': '#62b38a',
			'#b92b27': '#296e4c',
			'#a98cc9': '#5fb4ad'
		}
	},
	amber: {
		id: 'amber',
		name: 'Solar Ochre',
		accent: '#a95826',
		minLevel: 7,
		coinCost: 980,
		swaps: {
			'#68c3c9': '#d49a4c',
			'#3a9aa1': '#b36634',
			'#1c6d73': '#8a461c',
			'#5fb4ad': '#dfb062',
			'#9edbe0': '#e8d79e',
			'#d66970': '#d98c5a',
			'#b92b27': '#b36634',
			'#a98cc9': '#d4ab4e'
		}
	},
	stealth: {
		id: 'stealth',
		name: 'Carbon Stealth',
		accent: '#75756d',
		minLevel: 10,
		coinCost: 1450,
		swaps: {
			'#68c3c9': '#c7c7c0',
			'#3a9aa1': '#75756d',
			'#1c6d73': '#383935',
			'#5fb4ad': '#a1a199',
			'#9edbe0': '#dfdfda',
			'#d66970': '#a1a199',
			'#b92b27': '#52524c',
			'#a98cc9': '#a1a199',
			'#d49a4c': '#c7c7c0',
			'#62b38a': '#a1a199'
		}
	}
};

export function isShipSkinId(value: unknown): value is ShipSkinId {
	return (
		value === 'factory' ||
		value === 'crimson' ||
		value === 'emerald' ||
		value === 'amber' ||
		value === 'stealth'
	);
}

const HEX_PATTERN = /#[0-9a-fA-F]{6}\b/g;

export function applyShipSkin(svg: string, skinId: ShipSkinId): string {
	const swaps = SHIP_SKINS[skinId].swaps;
	if (skinId === 'factory') return svg;
	return svg.replace(HEX_PATTERN, (match) => {
		const lower = match.toLowerCase();
		return swaps[lower] ?? match;
	});
}
