import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 3 — Stelvio Park ("Alpine Switchbacks").
 * Genuine mountain pass climbing to +26m across wide spaced hairpin switchbacks,
 * gravel traps, and a fast downhill compression dive back to the start straight.
 */
export const STELVIO_PARK: TrackDefinition = {
	id: 'stelvio-park',
	name: 'Stelvio Park',
	subtitle: 'Alpine Switchbacks · +26m Mountain Climb & Gravel Traps',
	levelNumber: 3,
	biome: 'alpine',
	roadHalfWidth: 6.6,
	runoffWidth: 5.5,
	runoffSurface: 'gravel',
	targetLaps: 4,
	gridSize: 6,
	parTimes: { gold: 32.0, silver: 37.5, bronze: 45.0 },
	unlockHint: 'Earn Bronze medal on Azure Bay',
	controlPoints: [
		{ x: 0, y: 0.4, z: 40 },
		{ x: 0, y: 4.5, z: -75 },
		{ x: 85, y: 11.0, z: -135 },
		{ x: 185, y: 17.5, z: -140 },
		{ x: 225, y: 23.0, z: -75 },
		{ x: 156, y: 26.0, z: -34 },
		{ x: 96, y: 22.5, z: 24 },
		{ x: 162, y: 16.0, z: 80 },
		{ x: 248, y: 11.5, z: 112 },
		{ x: 218, y: 6.0, z: 192 },
		{ x: 100, y: 2.5, z: 205 },
		{ x: 18, y: 0.8, z: 140 }
	],
	kerbs: [
		{ startS: 0.13, endS: 0.21, side: 'right', style: 'flat', width: 1.6 },
		{ startS: 0.28, endS: 0.36, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.43, endS: 0.5, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.57, endS: 0.65, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.72, endS: 0.8, side: 'right', style: 'rumble', width: 1.7 },
		{ startS: 0.86, endS: 0.94, side: 'right', style: 'flat', width: 1.6 }
	],
	palette: {
		sky: '#cbd5e1',
		fog: '#e2e8f0',
		ground: '#475569',
		asphalt: '#272c38',
		runoff: '#78716c',
		barrierPrimary: '#b92b27',
		barrierSecondary: '#f1f5f9',
		kerbPrimary: '#b92b27',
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
