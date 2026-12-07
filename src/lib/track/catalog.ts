import { AZURE_BAY } from '#lib/track/circuits/azure-bay.js';
import { CLUB_CIRCUIT } from '#lib/track/circuits/club-circuit.js';
import { KERBSTONE_GP } from '#lib/track/circuits/kerbstone-gp.js';
import { STELVIO_PARK } from '#lib/track/circuits/stelvio-park.js';
import type { TrackDefinition } from '#lib/track/types.js';

export const TRACK_CATALOG: readonly TrackDefinition[] = [
	CLUB_CIRCUIT,
	AZURE_BAY,
	STELVIO_PARK,
	KERBSTONE_GP
];

export function getTrackById(id: string): TrackDefinition {
	return TRACK_CATALOG.find((track) => track.id === id) ?? CLUB_CIRCUIT;
}
