import { AZURE_BAY } from '#lib/games/kerb-racing/track/circuits/azure-bay.js';
import { CLUB_CIRCUIT } from '#lib/games/kerb-racing/track/circuits/club-circuit.js';
import { KERBSTONE_GP } from '#lib/games/kerb-racing/track/circuits/kerbstone-gp.js';
import { MONZA_STRAIGHTS } from '#lib/games/kerb-racing/track/circuits/monza-straights.js';
import { STELVIO_PARK } from '#lib/games/kerb-racing/track/circuits/stelvio-park.js';
import { SUZUKA_ESSES } from '#lib/games/kerb-racing/track/circuits/suzuka-esses.js';
import type { TrackDefinition } from '#lib/games/kerb-racing/track/types.js';

export const TRACK_CATALOG: readonly TrackDefinition[] = [
	CLUB_CIRCUIT,
	AZURE_BAY,
	STELVIO_PARK,
	KERBSTONE_GP,
	MONZA_STRAIGHTS,
	SUZUKA_ESSES
];

export function getTrackById(id: string): TrackDefinition {
	return TRACK_CATALOG.find((track) => track.id === id) ?? CLUB_CIRCUIT;
}
