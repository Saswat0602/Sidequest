import type { StackPaletteId } from '#lib/games/stack-tower/game/types.js';

export interface StackPaletteMood {
	readonly id: StackPaletteId;
	readonly label: string;
	readonly skyTopDay: string;
	readonly skyBottomDay: string;
	readonly skyTopNight: string;
	readonly skyBottomNight: string;
	readonly accentHex: number;
	readonly stops: readonly number[];
}

/** Curated, restrained harmonic palettes — never garish neon gradients. */
export const STACK_PALETTES: readonly StackPaletteMood[] = [
	{
		id: 'dawn',
		label: 'Dawn',
		skyTopDay: '#d7e2ea',
		skyBottomDay: '#f4ebe4',
		skyTopNight: '#171c29',
		skyBottomNight: '#2c2738',
		accentHex: 0xc97b68,
		stops: [0x587694, 0x7290a8, 0x94a8b8, 0xc2a8a2, 0xdc9f8b, 0xe8be98, 0xcc907d, 0x8b7b96]
	},
	{
		id: 'harbor',
		label: 'Harbor',
		skyTopDay: '#d4e4e7',
		skyBottomDay: '#eef2ef',
		skyTopNight: '#131d21',
		skyBottomNight: '#24353b',
		accentHex: 0x4fb3ae,
		stops: [0x3c6e7f, 0x488a91, 0x57a6a1, 0x79b8a8, 0xa8cbb8, 0xdcc99c, 0xcf9072, 0x677c8f]
	},
	{
		id: 'amber',
		label: 'Amber',
		skyTopDay: '#eae2d6',
		skyBottomDay: '#f6f1ea',
		skyTopNight: '#1f1a17',
		skyBottomNight: '#362a21',
		accentHex: 0xd1904e,
		stops: [0x6e5e56, 0x8f6c58, 0xb57f5c, 0xd49664, 0xe8af6e, 0xedd08c, 0xc4946f, 0x7f706b]
	},
	{
		id: 'nocturne',
		label: 'Nocturne',
		skyTopDay: '#dde1ec',
		skyBottomDay: '#f0eef5',
		skyTopNight: '#151621',
		skyBottomNight: '#282a3b',
		accentHex: 0x8694cf,
		stops: [0x47506d, 0x56648a, 0x6c7da8, 0x8796bf, 0xa6aed4, 0xc4abbf, 0xa087a6, 0x6b6587]
	}
];

export function getStackPalette(id: StackPaletteId): StackPaletteMood {
	for (let i = 0; i < STACK_PALETTES.length; i += 1) {
		if (STACK_PALETTES[i].id === id) return STACK_PALETTES[i];
	}
	return STACK_PALETTES[0];
}

function lerpChannel(a: number, b: number, t: number): number {
	return Math.round(a + (b - a) * t);
}

/** Smoothly interpolates slab RGB color across the palette's harmonic stops. */
export function sampleStackColor(paletteId: StackPaletteId, level: number): number {
	const stops = getStackPalette(paletteId).stops;
	const cycleLen = stops.length;
	const scaled = ((level % (cycleLen * 4)) + cycleLen * 4) % (cycleLen * 4);
	const pos = scaled / 4;
	const idxA = Math.floor(pos) % cycleLen;
	const idxB = (idxA + 1) % cycleLen;
	const t = pos - Math.floor(pos);

	const cA = stops[idxA];
	const cB = stops[idxB];
	const r = lerpChannel((cA >> 16) & 255, (cB >> 16) & 255, t);
	const g = lerpChannel((cA >> 8) & 255, (cB >> 8) & 255, t);
	const b = lerpChannel(cA & 255, cB & 255, t);
	return (r << 16) | (g << 8) | b;
}
