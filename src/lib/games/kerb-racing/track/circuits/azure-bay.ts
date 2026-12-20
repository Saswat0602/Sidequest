import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 2 — Azure Bay ("Coastal Ribbon").
 * Elongated crescent coastline swinging West-to-East through high-speed headland bends
 * and a sweeping bayfront S-curve back toward the harbor straight.
 */
export const AZURE_BAY: TrackDefinition = {
	id: 'azure-bay',
	name: 'Azure Bay',
	subtitle: 'Coastal Ribbon · Sweeping Headland & Harbor S-Bends',
	levelNumber: 2,
	biome: 'coastal',
	roadHalfWidth: 7.0,
	runoffWidth: 5.5,
	runoffSurface: 'grass',
	targetLaps: 3,
	gridSize: 6,
	parTimes: { gold: 27.0, silver: 32.0, bronze: 39.0 },
	unlockHint: 'Earn Bronze medal on Club Circuit',
	controlPoints: [
		{ x: 0, y: 0, z: 40 },
		{ x: 0, y: 1.5, z: -115 },
		{ x: -75, y: 4.5, z: -185 },
		{ x: -185, y: 6.2, z: -165 },
		{ x: -235, y: 4.8, z: -80 },
		{ x: -195, y: 2.5, z: 10 },
		{ x: -110, y: 1.2, z: 40 },
		{ x: -155, y: 2.0, z: 125 },
		{ x: -105, y: 3.4, z: 195 },
		{ x: -5, y: 2.2, z: 190 },
		{ x: 25, y: 1.0, z: 130 }
	],
	kerbs: [
		{ startS: 0.13, endS: 0.22, side: 'left', style: 'flat', width: 1.7 },
		{ startS: 0.26, endS: 0.34, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.39, endS: 0.46, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.5, endS: 0.57, side: 'left', style: 'flat', width: 1.7 },
		{ startS: 0.63, endS: 0.72, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.79, endS: 0.87, side: 'right', style: 'flat', width: 1.7 },
		{ startS: 0.9, endS: 0.96, side: 'left', style: 'rumble', width: 1.6 }
	],
	palette: {
		sky: '#7dd3fc',
		fog: '#e0f2fe',
		ground: '#16657a',
		asphalt: '#252b38',
		runoff: '#3e7f6b',
		barrierPrimary: '#d66970',
		barrierSecondary: '#f4f4f1',
		kerbPrimary: '#b92b27',
		kerbSecondary: '#f4f4f1'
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
