import type { CarId, HandlingPresetId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';
import type { MedalTier, SessionMode } from '#lib/games/kerb-racing/progression/types.js';

export interface PublicUser {
	readonly id: string;
	readonly handle: string;
	readonly authProvider: 'local' | 'google';
	readonly hasEmail: boolean;
}

export interface AuthSessionResponse {
	readonly online: boolean;
	readonly googleEnabled: boolean;
	readonly user: PublicUser | null;
}

export interface GlobalRankingRow {
	readonly rank: number;
	readonly userId: string;
	readonly handle: string;
	readonly arcadePoints: number;
	readonly goldMedals: number;
	readonly silverMedals: number;
	readonly bronzeMedals: number;
	readonly raceWins: number;
	readonly gamesPlayed?: number;
	readonly updatedAt: string;
}

export interface GameScoreRow {
	readonly rank: number;
	readonly userId: string;
	readonly handle: string;
	readonly gameSlug: string;
	readonly boardKey: string;
	readonly direction: 'asc' | 'desc';
	readonly value: number;
	readonly formattedValue: string;
	readonly meta: Readonly<Record<string, string | number | boolean>>;
	readonly updatedAt: string;
}

export interface GameResumeSummaryItem {
	readonly gameSlug: string;
	readonly resumeSummary: string;
	readonly updatedAt: string;
}

export interface AccountOverviewResponse {
	readonly online: boolean;
	readonly user: PublicUser | null;
	readonly summaries: Readonly<Record<string, GameResumeSummaryItem>>;
	readonly globalPoints: number;
}

export interface KerbTrackLeaderboardRow {
	readonly rank: number;
	readonly userId: string;
	readonly handle: string;
	readonly trackId: string;
	readonly mode: SessionMode;
	readonly carId: CarId;
	readonly liveryHex: string;
	readonly bestLapMs: number;
	readonly medal: MedalTier;
	readonly bestPosition: number | null;
	readonly updatedAt: string;
}

export interface SubmitKerbRecordPayload {
	readonly trackId: string;
	readonly mode: SessionMode;
	readonly carId: CarId;
	readonly liveryId: LiveryId;
	readonly handling: HandlingPresetId;
	readonly lapTimeSeconds: number;
	readonly playerPosition?: number;
}
