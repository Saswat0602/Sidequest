import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 1 — Club Circuit ("Kerb Academy").
 * Asymmetric L-boot club layout: main straight into a wide Turn 1 sweeper,
 * diagonal back-straight chicane, and a classic southern return hairpin.
 */
export const CLUB_CIRCUIT: TrackDefinition = {
	id: 'club-circuit',
	name: 'Club Circuit',
	subtitle: 'Kerb Academy · Wide Asphalt & Classic Boot Hairpin',
	levelNumber: 1,
	biome: 'club',
	roadHalfWidth: 7.5,
	runoffWidth: 6.0,
	runoffSurface: 'grass',
	targetLaps: 3,
	gridSize: 4,
	parTimes: { gold: 23.0, silver: 27.0, bronze: 33.0 },
	unlockHint: 'Unlocked by default',
	controlPoints: [
		{ x: 0, y: 0, z: 30 },
		{ x: 0, y: 0, z: -100 },
		{ x: 55, y: 0, z: -160 },
		{ x: 160, y: 0, z: -155 },
		{ x: 215, y: 0, z: -90 },
		{ x: 175, y: 0, z: -20 },
		{ x: 105, y: 0, z: 10 },
		{ x: 145, y: 0, z: 95 },
		{ x: 110, y: 0, z: 155 },
		{ x: 35, y: 0, z: 145 },
		{ x: 0, y: 0, z: 95 }
	],
	kerbs: [
		{ startS: 0.14, endS: 0.24, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.26, endS: 0.34, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.42, endS: 0.5, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.56, endS: 0.64, side: 'right', style: 'flat', width: 1.7 },
		{ startS: 0.72, endS: 0.81, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.86, endS: 0.94, side: 'right', style: 'flat', width: 1.7 }
	],
	drsZones: [{ startS: 0.03, endS: 0.13 }],
	palette: {
		sky: '#93c5fd',
		fog: '#bae6fd',
		ground: '#2d5a3c',
		asphalt: '#242936',
		runoff: '#376c48',
		barrierPrimary: '#b92b27',
		barrierSecondary: '#f4f4f1',
		kerbPrimary: '#b92b27',
		kerbSecondary: '#f4f4f1'
	},
	lighting: {
		hemiSky: '#f0f9ff',
		hemiGround: '#2f4f3b',
		hemiIntensity: 1.05,
		sunColor: '#fffbeb',
		sunIntensity: 2.1,
		sunPosition: [60, 110, 45],
		night: false
	}
};
