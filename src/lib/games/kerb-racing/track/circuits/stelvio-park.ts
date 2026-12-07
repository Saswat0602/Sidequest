import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 3 — Stelvio Park ("Alpine Switchback").
 * Steep elevation climbs, downhill compressions, narrow apexes, and gravel traps.
 */
export const STELVIO_PARK: TrackDefinition = {
	id: 'stelvio-park',
	name: 'Stelvio Park',
	subtitle: 'Alpine Switchback · Elevation Climbs & Gravel Traps',
	levelNumber: 3,
	biome: 'alpine',
	roadHalfWidth: 6.6,
	runoffWidth: 5.5,
	runoffSurface: 'gravel',
	targetLaps: 4,
	gridSize: 6,
	parTimes: { gold: 27.0, silver: 31.5, bronze: 38.0 },
	unlockHint: 'Earn Bronze medal on Azure Bay',
	controlPoints: [
		{ x: 0, y: 0, z: 20 },
		{ x: 0, y: 5.5, z: -100 },
		{ x: 70, y: 14.5, z: -165 },
		{ x: 175, y: 21.0, z: -155 },
		{ x: 225, y: 19.0, z: -70 },
		{ x: 145, y: 13.5, z: -30 },
		{ x: 220, y: 9.0, z: 45 },
		{ x: 200, y: 4.5, z: 145 },
		{ x: 115, y: 2.5, z: 175 },
		{ x: 30, y: 1.0, z: 115 }
	],
	kerbs: [
		{ startS: 0.14, endS: 0.24, side: 'right', style: 'flat', width: 1.6 },
		{ startS: 0.36, endS: 0.44, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.46, endS: 0.55, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.58, endS: 0.67, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.74, endS: 0.84, side: 'right', style: 'flat', width: 1.7 },
		{ startS: 0.88, endS: 0.96, side: 'right', style: 'rumble', width: 1.6 }
	],
	palette: {
		sky: '#cbd5e1',
		fog: '#e2e8f0',
		ground: '#475569',
		asphalt: '#272c38',
		runoff: '#78716c',
		barrierPrimary: '#e11d48',
		barrierSecondary: '#f1f5f9',
		kerbPrimary: '#e11d48',
		kerbSecondary: '#f1f5f9'
	},
	lighting: {
		hemiSky: '#f8fafc',
		hemiGround: '#334155',
		hemiIntensity: 1.0,
		sunColor: '#f1f5f9',
		sunIntensity: 1.95,
		sunPosition: [-80, 120, 90],
		night: false
	}
};
