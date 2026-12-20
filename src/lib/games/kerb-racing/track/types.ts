import type { Vec3 } from '#lib/games/kerb-racing/track/spline.js';

export type SurfaceType = 'asphalt' | 'kerb_flat' | 'kerb_rumble' | 'grass' | 'gravel';

export type KerbSide = 'left' | 'right';

export type KerbStyle = 'flat' | 'rumble';

export interface KerbSegment {
	readonly startS: number;
	readonly endS: number;
	readonly side: KerbSide;
	readonly style: KerbStyle;
	readonly width: number;
}

export type TrackBiome = 'club' | 'coastal' | 'alpine' | 'midnight';

export type TrackDirection = 'forward' | 'reverse';

export interface DrsZone {
	readonly startS: number;
	readonly endS: number;
}

export interface TrackLighting {
	readonly hemiSky: string;
	readonly hemiGround: string;
	readonly hemiIntensity: number;
	readonly sunColor: string;
	readonly sunIntensity: number;
	readonly sunPosition: readonly [number, number, number];
	readonly night: boolean;
}

export interface ParTimes {
	readonly gold: number;
	readonly silver: number;
	readonly bronze: number;
}

export interface TrackPalette {
	readonly sky: string;
	readonly fog: string;
	readonly ground: string;
	readonly asphalt: string;
	readonly runoff: string;
	readonly barrierPrimary: string;
	readonly barrierSecondary: string;
	readonly kerbPrimary?: string;
	readonly kerbSecondary?: string;
}

export interface TrackDefinition {
	readonly id: string;
	readonly name: string;
	readonly subtitle: string;
	readonly levelNumber: number;
	readonly biome: TrackBiome;
	readonly controlPoints: readonly Vec3[];
	readonly roadHalfWidth: number;
	readonly runoffWidth: number;
	readonly runoffSurface: 'grass' | 'gravel';
	readonly kerbs: readonly KerbSegment[];
	readonly drsZones?: readonly DrsZone[];
	readonly palette: TrackPalette;
	readonly lighting: TrackLighting;
	readonly parTimes: ParTimes;
	readonly targetLaps: number;
	readonly gridSize: number;
	readonly unlockHint: string;
}

export interface SurfaceProperties {
	readonly grip: number;
	readonly drag: number;
	readonly bumpAmplitude: number;
}

export interface TrackProjection {
	s: number;
	d: number;
	elevation: number;
	tangent: Vec3;
	right: Vec3;
	curvature: number;
	surface: SurfaceType;
	properties: SurfaceProperties;
	withinBarriers: boolean;
}

export interface TrackValidationResult {
	readonly valid: boolean;
	readonly errors: readonly string[];
	readonly totalLength: number;
	readonly minNonAdjacentClearance: number;
}
