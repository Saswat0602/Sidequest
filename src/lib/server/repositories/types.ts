import type { CarId, LiveryId } from '#lib/games/kerb-racing/physics/catalog.js';
import type {
	CareerSaveData,
	MedalTier,
	SessionMode
} from '#lib/games/kerb-racing/progression/types.js';
import type {
	GameScoreRow,
	GlobalRankingRow,
	KerbTrackLeaderboardRow
} from '#lib/platform/leaderboard/types.js';

export interface UserDoc {
	readonly _id: string;
	readonly handle: string;
	readonly handleLower: string;
	readonly passwordHash: string | null;
	readonly authProvider: 'local' | 'google';
	readonly emailEncrypted: string | null;
	readonly emailHash: string | null;
	readonly googleSubHash: string | null;
	readonly createdAt: Date;
	readonly updatedAt: Date;
}

export interface SessionDoc {
	readonly _id: string;
	readonly tokenHash: string;
	readonly userId: string;
	readonly expiresAt: Date;
	readonly createdAt: Date;
}

export interface GlobalRankingDoc {
	readonly userId: string;
	readonly handle: string;
	readonly arcadePoints: number;
	readonly goldMedals: number;
	readonly silverMedals: number;
	readonly bronzeMedals: number;
	readonly raceWins: number;
	readonly perGamePoints?: Readonly<Record<string, number>>;
	readonly gamesPlayed?: number;
	readonly updatedAt: Date;
}

export interface GameStateDoc {
	readonly userId: string;
	readonly gameSlug: string;
	readonly schemaVersion: number;
	readonly resumeSummary: string;
	readonly state: Record<string, unknown>;
	readonly updatedAt: Date;
}

export interface GameScoreDoc {
	readonly userId: string;
	readonly handle: string;
	readonly gameSlug: string;
	readonly boardKey: string;
	readonly direction: 'asc' | 'desc';
	readonly value: number;
	readonly sortKey: number;
	readonly formattedValue: string;
	readonly pointsEarned: number;
	readonly meta: Readonly<Record<string, string | number | boolean>>;
	readonly updatedAt: Date;
}

export interface KerbCareerDoc {
	readonly userId: string;
	readonly save: CareerSaveData;
	readonly raceWins: number;
	readonly updatedAt: Date;
}

export interface KerbTrackRecordDoc {
	readonly userId: string;
	readonly handle: string;
	readonly trackId: string;
	readonly mode: SessionMode;
	readonly carId: CarId;
	readonly liveryId: LiveryId;
	readonly liveryHex: string;
	readonly bestLapMs: number;
	readonly medal: MedalTier;
	readonly bestPosition: number | null;
	readonly updatedAt: Date;
}

export interface UserRepository {
	findById: (id: string) => Promise<UserDoc | null>;
	findByHandleLower: (handleLower: string) => Promise<UserDoc | null>;
	findByGoogleSubHash: (googleSubHash: string) => Promise<UserDoc | null>;
	findByEmailHash: (emailHash: string) => Promise<UserDoc | null>;
	createUser: (user: UserDoc) => Promise<void>;
	linkGoogleAccount: (
		userId: string,
		googleSubHash: string,
		emailEncrypted: string | null,
		emailHash: string | null
	) => Promise<void>;
	createSession: (session: SessionDoc) => Promise<void>;
	findValidSessionByTokenHash: (tokenHash: string, now: Date) => Promise<SessionDoc | null>;
	deleteSessionByTokenHash: (tokenHash: string) => Promise<void>;
}

export interface GlobalLeaderboardRepository {
	getUserRanking: (userId: string) => Promise<GlobalRankingDoc | null>;
	upsertRanking: (doc: GlobalRankingDoc) => Promise<void>;
	getTopRankings: (limit: number) => Promise<GlobalRankingRow[]>;
}

export interface UnifiedGameRepository {
	getGameState: (userId: string, gameSlug: string) => Promise<GameStateDoc | null>;
	listUserGameStates: (userId: string) => Promise<GameStateDoc[]>;
	saveGameState: (doc: GameStateDoc) => Promise<void>;
	getUserScore: (
		userId: string,
		gameSlug: string,
		boardKey: string
	) => Promise<GameScoreDoc | null>;
	listUserGameScores: (userId: string, gameSlug: string) => Promise<GameScoreDoc[]>;
	upsertGameScore: (doc: GameScoreDoc) => Promise<void>;
	getLeaderboard: (gameSlug: string, boardKey: string, limit: number) => Promise<GameScoreRow[]>;
}

export interface KerbRacingRepository {
	getCareer: (userId: string) => Promise<KerbCareerDoc | null>;
	saveCareer: (doc: KerbCareerDoc) => Promise<void>;
	getUserTrackRecord: (
		userId: string,
		trackId: string,
		mode: SessionMode
	) => Promise<KerbTrackRecordDoc | null>;
	upsertTrackRecord: (doc: KerbTrackRecordDoc) => Promise<void>;
	getTrackLeaderboard: (
		trackId: string,
		mode: SessionMode,
		limit: number
	) => Promise<KerbTrackLeaderboardRow[]>;
}
