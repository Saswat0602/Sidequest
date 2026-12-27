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
		skyTopNight: '#12151f',
		skyBottomNight: '#23202d',
		accentHex: 0xb96c5a,
		stops: [0x3d556e, 0x567085, 0x7a8a99, 0xa8928d, 0xc7927e, 0xd4a987, 0xb57c6a, 0x6f6178]
	},
	{
		id: 'harbor',
		label: 'Harbor',
		skyTopDay: '#d4e4e7',
		skyBottomDay: '#eef2ef',
		skyTopNight: '#0f171a',
		skyBottomNight: '#1c2b2f',
		accentHex: 0x3b8f8c,
		stops: [0x264653, 0x2f6168, 0x3e7d7b, 0x5d9689, 0x8fb09e, 0xc8b58a, 0xb97c5e, 0x4b5c6b]
	},
	{
		id: 'amber',
		label: 'Amber',
		skyTopDay: '#eae2d6',
		skyBottomDay: '#f6f1ea',
		skyTopNight: '#171412',
		skyBottomNight: '#2b221b',
		accentHex: 0xb97c3e,
		stops: [0x4a3f3a, 0x6c5142, 0x8f6246, 0xb3784a, 0xcf9558, 0xd9b372, 0xa67a58, 0x5b504d]
	},
	{
		id: 'nocturne',
		label: 'Nocturne',
		skyTopDay: '#dde1ec',
		skyBottomDay: '#f0eef5',
		skyTopNight: '#111114',
		skyBottomNight: '#1f202c',
		accentHex: 0x6e7bb5,
		stops: [0x2b3042, 0x3a435e, 0x4e5b7d, 0x69769c, 0x8b92b5, 0xa992a8, 0x856d8a, 0x4b4661]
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
