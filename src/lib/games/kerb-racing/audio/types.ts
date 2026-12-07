import type { SurfaceType } from '#lib/games/kerb-racing/track/types.js';

export type SoundCue = 'sector' | 'lap' | 'best_lap';

export interface AudioTelemetry {
	speedMps: number;
	rpmNormalized: number;
	gear: number;
	throttle: number;
	slipAngle: number;
	surface: SurfaceType;
	hitBarrierEdge: boolean;
	paused: boolean;
}
