import type { TrackDefinition } from '#lib/track/types.js';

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
	roadHalfWidth: 7.5,
	runoffWidth: 6.0,
	runoffSurface: 'grass',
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
		// Turn 1 right sweeper: inside flat apex + outside exit rumble
		{ startS: 0.14, endS: 0.24, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.23, endS: 0.3, side: 'left', style: 'rumble', width: 1.6 },
		// Turn 2-3 chicane: right entry -> left mid-apex -> right exit
		{ startS: 0.35, endS: 0.41, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.43, endS: 0.51, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.52, endS: 0.59, side: 'right', style: 'flat', width: 1.6 },
		// Turn 5 hairpin: inside apex flat kerb + outside exit rumble
		{ startS: 0.72, endS: 0.82, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.81, endS: 0.88, side: 'left', style: 'rumble', width: 1.7 },
		// Final corner onto main straight
		{ startS: 0.9, endS: 0.96, side: 'right', style: 'flat', width: 1.7 }
	],
	palette: {
		sky: '#0c192c',
		fog: '#102138',
		ground: '#1b3b28',
		asphalt: '#242936',
		runoff: '#264d33',
		barrierPrimary: '#dc2626',
		barrierSecondary: '#f8fafc'
	}
};
