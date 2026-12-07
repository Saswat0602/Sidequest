import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 4 — Kerbstone GP ("Midnight Championship").
 * Long main straight, double-apex sweeper, stadium S-section, and neon portal arches.
 */
export const KERBSTONE_GP: TrackDefinition = {
	id: 'kerbstone-gp',
	name: 'Kerbstone GP',
	subtitle: 'Championship Finale · Dusk Stadium & High-Speed Apexes',
	levelNumber: 4,
	biome: 'midnight',
	roadHalfWidth: 7.2,
	runoffWidth: 5.5,
	runoffSurface: 'grass',
	targetLaps: 5,
	gridSize: 8,
	parTimes: { gold: 30.0, silver: 35.0, bronze: 42.0 },
	unlockHint: 'Earn Bronze medal on Stelvio Park',
	controlPoints: [
		{ x: 0, y: 0, z: 40 },
		{ x: 0, y: 0, z: -135 },
		{ x: 65, y: 3.5, z: -205 },
		{ x: 165, y: 7.0, z: -195 },
		{ x: 235, y: 6.0, z: -110 },
		{ x: 175, y: 2.5, z: -45 },
		{ x: 245, y: 1.0, z: 35 },
		{ x: 250, y: 0.5, z: 145 },
		{ x: 165, y: 2.0, z: 205 },
		{ x: 85, y: 3.5, z: 155 },
		{ x: 25, y: 1.0, z: 130 }
	],
	kerbs: [
		{ startS: 0.16, endS: 0.28, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.28, endS: 0.35, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.4, endS: 0.49, side: 'left', style: 'rumble', width: 1.8 },
		{ startS: 0.51, endS: 0.59, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.72, endS: 0.81, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.83, endS: 0.9, side: 'left', style: 'rumble', width: 1.7 },
		{ startS: 0.91, endS: 0.97, side: 'right', style: 'flat', width: 1.7 }
	],
	palette: {
		sky: '#060a14',
		fog: '#091020',
		ground: '#0b1220',
		asphalt: '#161b26',
		runoff: '#172033',
		barrierPrimary: '#06b6d4',
		barrierSecondary: '#1e293b',
		kerbPrimary: '#06b6d4',
		kerbSecondary: '#f8fafc'
	},
	lighting: {
		hemiSky: '#38bdf8',
		hemiGround: '#0f172a',
		hemiIntensity: 0.85,
		sunColor: '#93c5fd',
		sunIntensity: 1.15,
		sunPosition: [45, 130, -55],
		night: true
	}
};
