import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 2 — Azure Bay ("Coastal Chicane").
 * High-speed coastal sweepers feeding a technical S-chicane with raised rumble kerbs.
 */
export const AZURE_BAY: TrackDefinition = {
	id: 'azure-bay',
	name: 'Azure Bay',
	subtitle: 'Coastal Chicane · Rumble Kerbs & Ocean Sweepers',
	levelNumber: 2,
	biome: 'coastal',
	roadHalfWidth: 7.0,
	runoffWidth: 5.5,
	runoffSurface: 'grass',
	targetLaps: 3,
	gridSize: 6,
	parTimes: { gold: 24.0, silver: 28.0, bronze: 34.0 },
	unlockHint: 'Earn Bronze medal on Club Circuit',
	controlPoints: [
		{ x: 0, y: 0, z: 30 },
		{ x: 0, y: 1.5, z: -105 },
		{ x: 65, y: 4.8, z: -165 },
		{ x: 170, y: 6.2, z: -145 },
		{ x: 220, y: 3.8, z: -60 },
		{ x: 160, y: 1.5, z: -5 },
		{ x: 225, y: 0.8, z: 70 },
		{ x: 185, y: 2.2, z: 165 },
		{ x: 95, y: 3.0, z: 185 },
		{ x: 20, y: 1.0, z: 130 }
	],
	kerbs: [
		{ startS: 0.14, endS: 0.25, side: 'right', style: 'flat', width: 1.7 },
		{ startS: 0.26, endS: 0.34, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.42, endS: 0.5, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.5, endS: 0.58, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.58, endS: 0.65, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.74, endS: 0.84, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.88, endS: 0.95, side: 'right', style: 'rumble', width: 1.6 }
	],
	palette: {
		sky: '#7dd3fc',
		fog: '#e0f2fe',
		ground: '#16657a',
		asphalt: '#252b38',
		runoff: '#3e7f6b',
		barrierPrimary: '#f43f5e',
		barrierSecondary: '#f8fafc',
		kerbPrimary: '#f43f5e',
		kerbSecondary: '#f8fafc'
	},
	lighting: {
		hemiSky: '#fff7ed',
		hemiGround: '#155e75',
		hemiIntensity: 1.1,
		sunColor: '#fde68a',
		sunIntensity: 2.25,
		sunPosition: [-90, 95, 110],
		night: false
	}
};
