import type { GameScoreRow, GlobalRankingRow } from '#lib/platform/leaderboard/types.js';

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

export const GLOBAL_RANKING_VERSION = 2;

export interface GlobalRankingDoc {
	readonly rankingVersion?: number;
	readonly revision?: number;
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
	readonly revision?: number;
	readonly userId: string;
	readonly gameSlug: string;
	readonly schemaVersion: number;
	readonly resumeSummary: string;
	readonly state: Record<string, unknown>;
	readonly updatedAt: Date;
}

export interface GameScoreDoc {
	readonly revision?: number;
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
	upsertRanking: (doc: GlobalRankingDoc, previousRevision: number | null) => Promise<boolean>;
	getTopRankings: (limit: number) => Promise<GlobalRankingRow[]>;
}

export interface UnifiedGameRepository {
	getGameState: (userId: string, gameSlug: string) => Promise<GameStateDoc | null>;
	listUserGameStates: (userId: string) => Promise<GameStateDoc[]>;
	saveGameState: (doc: GameStateDoc, previousRevision: number | null) => Promise<boolean>;
	getUserScore: (
		userId: string,
		gameSlug: string,
		boardKey: string
	) => Promise<GameScoreDoc | null>;
	listUserGameScores: (userId: string, gameSlug: string) => Promise<GameScoreDoc[]>;
	upsertGameScore: (doc: GameScoreDoc, previousRevision: number | null) => Promise<boolean>;
	getLeaderboard: (gameSlug: string, boardKey: string, limit: number) => Promise<GameScoreRow[]>;
}
