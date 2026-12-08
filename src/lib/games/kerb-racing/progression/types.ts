import type { CarId, HandlingPresetId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';

export type TrackAtmosphereMode = 'auto' | 'day' | 'night';

export type SessionMode = 'race' | 'time-trial';

export interface TrackRecord {
	readonly bestLapSeconds: number | null;
	readonly medal: MedalTier;
	readonly completedLaps: number;
}

export interface CareerSaveData {
	readonly version: 1;
	readonly selectedTrackId: string;
	readonly selectedCarId: CarId;
	readonly selectedLiveryId: LiveryId;
	readonly selectedHandling: HandlingPresetId;
	readonly atmosphere: TrackAtmosphereMode;
	readonly selectedMode: SessionMode;
	readonly muted: boolean;
	readonly records: Readonly<Record<string, TrackRecord>>;
}

export interface LapProgressionOutcome {
	readonly save: CareerSaveData;
	readonly medalEarned: MedalTier;
	readonly isNewBest: boolean;
	readonly unlockedTrackId: string | null;
}
