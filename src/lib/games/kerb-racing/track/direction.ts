import type {
	DrsZone,
	KerbSegment,
	TrackDefinition,
	TrackDirection
} from '#lib/games/kerb-racing/track/types.js';

function wrapUnit(v: number): number {
	const r = v % 1;
	return r < 0 ? r + 1 : r;
}

function mirrorKerb(k: KerbSegment): KerbSegment {
	return {
		startS: wrapUnit(1 - k.endS),
		endS: wrapUnit(1 - k.startS),
		side: k.side === 'left' ? 'right' : 'left',
		style: k.style,
		width: k.width
	};
}

function mirrorDrsZone(z: DrsZone): DrsZone {
	return {
		startS: wrapUnit(1 - z.endS),
		endS: wrapUnit(1 - z.startS)
	};
}

/**
 * Produces a forward or reversed TrackDefinition keeping controlPoints[0] anchored
 * at the Start/Finish straight while mirroring kerb sides/intervals and DRS zones.
 */
export function buildDirectedTrack(
	track: TrackDefinition,
	direction: TrackDirection
): TrackDefinition {
	if (direction === 'forward') return track;
	const [start, ...rest] = track.controlPoints;
	const reversedPoints = start ? [start, ...rest.slice().reverse()] : [];
	return {
		...track,
		controlPoints: reversedPoints,
		kerbs: track.kerbs.map(mirrorKerb),
		drsZones: track.drsZones ? track.drsZones.map(mirrorDrsZone) : undefined
	};
}
