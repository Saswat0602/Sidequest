import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 4 — Kerbstone GP ("Floodlit Carbon Circuit").
 * Championship night circuit in restrained matte carbon with crimson/ivory apex kerbs:
 * long pit straight, heavy Turn 1 complex, fast sweeping S-arc, and tight stadium finale.
 */
export const KERBSTONE_GP: TrackDefinition = {
	id: 'kerbstone-gp',
	name: 'Kerbstone GP',
	subtitle: 'Championship Finale · Floodlit Carbon Stadium & Fast Arc',
	levelNumber: 4,
	biome: 'midnight',
	roadHalfWidth: 7.2,
	runoffWidth: 5.5,
	runoffSurface: 'grass',
	targetLaps: 5,
	gridSize: 8,
	parTimes: { gold: 34.0, silver: 39.5, bronze: 47.0 },
	unlockHint: 'Earn Bronze medal on Stelvio Park',
	controlPoints: [
		{ x: 0, y: 0.35, z: 60 },
		{ x: 0, y: 0.35, z: -155 },
		{ x: 70, y: 2.5, z: -225 },
		{ x: 195, y: 5.5, z: -220 },
		{ x: 270, y: 6.5, z: -130 },
		{ x: 245, y: 4.5, z: -35 },
		{ x: 155, y: 2.0, z: -10 },
		{ x: 120, y: 1.5, z: 75 },
		{ x: 225, y: 2.0, z: 135 },
		{ x: 215, y: 3.0, z: 220 },
		{ x: 95, y: 2.0, z: 225 },
		{ x: 12, y: 0.75, z: 165 }
	],
	kerbs: [
		{ startS: 0.14, endS: 0.22, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.27, endS: 0.34, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.42, endS: 0.49, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.54, endS: 0.62, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.67, endS: 0.74, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.81, endS: 0.88, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.91, endS: 0.97, side: 'right', style: 'flat', width: 1.7 }
	],
	drsZones: [{ startS: 0.02, endS: 0.13 }],
	palette: {
		sky: '#121211',
		fog: '#171715',
		ground: '#1a1a18',
		asphalt: '#242422',
		runoff: '#262825',
		barrierPrimary: '#b92b27',
		barrierSecondary: '#e5e5e0',
		kerbPrimary: '#b92b27',
		kerbSecondary: '#f4f4f1'
	},
	lighting: {
		hemiSky: '#d4d4ce',
		hemiGround: '#1a1a18',
		hemiIntensity: 0.88,
		sunColor: '#f4f4f1',
		sunIntensity: 1.35,
		sunPosition: [45, 130, -55],
		night: true
	}
};
