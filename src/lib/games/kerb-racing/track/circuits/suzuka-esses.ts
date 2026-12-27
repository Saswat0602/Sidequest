import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 6 — Suzuka Esses ("Rhythm Pass").
 * Technical flowing S-curve sequence leading through a sweeping high-speed apex
 * into an elongated spoon hairpin and long return straight.
 */
export const SUZUKA_ESSES: TrackDefinition = {
	id: 'suzuka-esses',
	name: 'Suzuka Esses',
	subtitle: 'Rhythm Pass · Flowing S-Curves & Wide Spoon Hairpin',
	levelNumber: 6,
	biome: 'alpine',
	roadHalfWidth: 7.0,
	runoffWidth: 5.5,
	runoffSurface: 'grass',
	targetLaps: 4,
	gridSize: 8,
	parTimes: { gold: 34.0, silver: 39.5, bronze: 47.0 },
	unlockHint: 'Earn Bronze medal on Monza Straights',
	controlPoints: [
		{ x: 0, y: 0.15, z: 75 },
		{ x: 0, y: 1.0, z: -95 },
		{ x: 60, y: 3.5, z: -150 },
		{ x: 135, y: 5.5, z: -110 },
		{ x: 205, y: 7.0, z: -155 },
		{ x: 265, y: 8.5, z: -90 },
		{ x: 260, y: 6.5, z: 20 },
		{ x: 205, y: 4.5, z: 110 },
		{ x: 235, y: 2.8, z: 200 },
		{ x: 140, y: 1.5, z: 240 },
		{ x: 40, y: 0.5, z: 205 }
	],
	kerbs: [
		{ startS: 0.13, endS: 0.2, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.22, endS: 0.28, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.31, endS: 0.37, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.4, endS: 0.46, side: 'right', style: 'flat', width: 1.7 },
		{ startS: 0.58, endS: 0.67, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.74, endS: 0.84, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.89, endS: 0.96, side: 'right', style: 'rumble', width: 1.7 }
	],
	drsZones: [{ startS: 0.03, endS: 0.12 }],
	palette: {
		sky: '#d6d3d1',
		fog: '#e7e5e4',
		ground: '#4a4e47',
		asphalt: '#242422',
		runoff: '#4d6149',
		barrierPrimary: '#a95826',
		barrierSecondary: '#f4f4f1',
		kerbPrimary: '#a95826',
		kerbSecondary: '#f4f4f1'
	},
	lighting: {
		hemiSky: '#fafaf9',
		hemiGround: '#3d3f39',
		hemiIntensity: 1.02,
		sunColor: '#fef3c7',
		sunIntensity: 2.0,
		sunPosition: [-70, 115, 70],
		night: false
	}
};
