import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 1 — Club Circuit ("Kerb Academy").
 * Wide asphalt, forgiving grass runoff, fast Turn 1 sweeper, left-right chicane,
 * and a heavy-braking hairpin leading back to the main straight.
 */
export const CLUB_CIRCUIT: TrackDefinition = {
	id: 'club-circuit',
	name: 'Club Circuit',
	subtitle: 'Kerb Academy · Wide Asphalt & Classic Apexes',
	levelNumber: 1,
	biome: 'club',
	roadHalfWidth: 7.5,
	runoffWidth: 6.0,
	runoffSurface: 'grass',
	targetLaps: 3,
	gridSize: 4,
	parTimes: { gold: 21.0, silver: 24.5, bronze: 30.0 },
	unlockHint: 'Unlocked by default',
	controlPoints: [
		{ x: 0, y: 0, z: 20 },
		{ x: 0, y: 0, z: -90 },
		{ x: 45, y: 0, z: -145 },
		{ x: 125, y: 0, z: -140 },
		{ x: 165, y: 0, z: -80 },
		{ x: 120, y: 0, z: -35 },
		{ x: 175, y: 0, z: 35 },
		{ x: 175, y: 0, z: 125 },
		{ x: 125, y: 0, z: 165 },
		{ x: 60, y: 0, z: 145 },
		{ x: 15, y: 0, z: 105 }
	],
	kerbs: [
		{ startS: 0.14, endS: 0.24, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.23, endS: 0.3, side: 'left', style: 'rumble', width: 1.6 },
		{ startS: 0.35, endS: 0.41, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.43, endS: 0.51, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.52, endS: 0.59, side: 'right', style: 'flat', width: 1.6 },
		{ startS: 0.72, endS: 0.82, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.81, endS: 0.88, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.9, endS: 0.96, side: 'right', style: 'flat', width: 1.7 }
	],
	palette: {
		sky: '#93c5fd',
		fog: '#bae6fd',
		ground: '#2d5a3c',
		asphalt: '#242936',
		runoff: '#376c48',
		barrierPrimary: '#dc2626',
		barrierSecondary: '#f8fafc',
		kerbPrimary: '#dc2626',
		kerbSecondary: '#f8fafc'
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
