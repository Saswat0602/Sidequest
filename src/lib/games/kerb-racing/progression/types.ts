import type { WalletState } from '#lib/platform/progression/economy.js';
import type { CarId, HandlingPresetId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';
import type { TrackDirection } from '#lib/games/kerb-racing/track/types.js';

export type GarageUpgradeTrack = 'engine' | 'aero' | 'brakes' | 'tyres' | 'drs';

export type GarageUpgrades = Readonly<Record<GarageUpgradeTrack, number>>;

export type SpecClass = 'stock' | 'tuned';

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';

export type TrackAtmosphereMode = 'auto' | 'day' | 'night';

export type SessionMode = 'race' | 'time-trial';

export type AiDifficultyId = 'rookie' | 'club' | 'pro' | 'ace';

export type TransmissionMode = 'auto' | 'manual';

export const RACE_LAP_OPTIONS = [1, 3, 5, 10] as const;
export type RaceLapOption = (typeof RACE_LAP_OPTIONS)[number];
export const MAX_GRID_RIVALS = 11;

export interface RaceConfig {
	readonly laps: RaceLapOption;
	readonly aiDifficulty: AiDifficultyId;
	readonly gridRivals: number;
	readonly direction: TrackDirection;
	readonly racingLineEnabled: boolean;
	readonly transmission: TransmissionMode;
}

export interface TrackRecord {
	readonly bestLapSeconds: number | null;
	readonly medal: MedalTier;
	readonly completedLaps: number;
}

export interface CareerSaveData {
	readonly version: 2;
	readonly selectedTrackId: string;
	readonly selectedCarId: CarId;
	readonly selectedLiveryId: LiveryId;
	readonly selectedHandling: HandlingPresetId;
	readonly atmosphere: TrackAtmosphereMode;
	readonly selectedMode: SessionMode;
	readonly raceLaps: RaceLapOption;
	readonly aiDifficulty: AiDifficultyId;
	readonly gridRivals: number;
	readonly trackDirection: TrackDirection;
	readonly racingLineEnabled: boolean;
	readonly transmission: TransmissionMode;
	readonly muted: boolean;
	readonly wallet: WalletState;
	readonly unlockedCars: readonly CarId[];
	readonly unlockedLiveries: readonly LiveryId[];
	readonly carUpgrades: GarageUpgrades;
	readonly lastDailyWinDay: string | null;
	readonly recentPurchaseIds: readonly string[];
	readonly grandfatheredLegacy?: boolean;
	readonly records: Readonly<Record<string, TrackRecord>>;
}

export interface LapProgressionOutcome {
	readonly save: CareerSaveData;
	readonly medalEarned: MedalTier;
	readonly isNewBest: boolean;
	readonly unlockedTrackId: string | null;
}
