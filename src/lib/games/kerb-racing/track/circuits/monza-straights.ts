import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

/**
 * Level 5 — Monza Straights ("Speed Temple").
 * Long twin-straight power circuit rewarding top speed, DRS slipstreams,
 * heavy late braking into chicanes, and a wide sweeping Parabolica exit.
 */
export const MONZA_STRAIGHTS: TrackDefinition = {
	id: 'monza-straights',
	name: 'Monza Straights',
	subtitle: 'Speed Temple · Twin Full-Throttle Straights & Chicanes',
	levelNumber: 5,
	biome: 'club',
	roadHalfWidth: 7.4,
	runoffWidth: 6.0,
	runoffSurface: 'gravel',
	targetLaps: 4,
	gridSize: 8,
	parTimes: { gold: 31.0, silver: 36.0, bronze: 43.0 },
	unlockHint: 'Earn Bronze medal on Kerbstone GP',
	controlPoints: [
		{ x: 0, y: 0, z: 120 },
		{ x: 0, y: 0, z: -155 },
		{ x: 42, y: 0, z: -218 },
		{ x: 112, y: 0, z: -232 },
		{ x: 168, y: 0, z: -185 },
		{ x: 155, y: 0, z: -115 },
		{ x: 160, y: 0, z: 85 },
		{ x: 175, y: 0, z: 175 },
		{ x: 115, y: 0, z: 235 },
		{ x: 35, y: 0, z: 220 }
	],
	kerbs: [
		{ startS: 0.24, endS: 0.3, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.31, endS: 0.36, side: 'right', style: 'rumble', width: 1.8 },
		{ startS: 0.42, endS: 0.48, side: 'right', style: 'flat', width: 1.7 },
		{ startS: 0.72, endS: 0.81, side: 'right', style: 'flat', width: 1.8 },
		{ startS: 0.83, endS: 0.9, side: 'right', style: 'rumble', width: 1.8 }
	],
	drsZones: [
		{ startS: 0.04, endS: 0.21 },
		{ startS: 0.51, endS: 0.69 }
	],
	palette: {
		sky: '#93c5fd',
		fog: '#dbeafe',
		ground: '#33593a',
		asphalt: '#22262e',
		runoff: '#8a8275',
		barrierPrimary: '#1f6e4a',
		barrierSecondary: '#f4f4f1',
		kerbPrimary: '#1f6e4a',
		kerbSecondary: '#f4f4f1'
	},
	lighting: {
		hemiSky: '#fff7ed',
		hemiGround: '#334d36',
		hemiIntensity: 1.08,
		sunColor: '#fde68a',
		sunIntensity: 2.2,
		sunPosition: [110, 95, -40],
		night: false
	}
};
