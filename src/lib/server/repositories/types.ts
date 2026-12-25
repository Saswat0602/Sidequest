import type { GameAccentPresetId } from '#lib/platform/game-catalog.js';
import type {
	GameScoreRow,
	GlobalPlayerRankSummary,
	GlobalRankingRow,
	LeaderboardPeriod,
	PlayerRankSummary
} from '#lib/platform/leaderboard/types.js';
import type {
	AccountPreferences,
	AvatarEmblemId,
	SupportCategory
} from '#lib/platform/profile/types.js';
import type { UnifiedGameMetrics } from '#lib/platform/progression/types.js';

export interface UserDoc {
	readonly _id: string;
	readonly handle: string;
	readonly handleLower: string;
	readonly passwordHash: string | null;
	readonly authProvider: 'local' | 'google';
	readonly emailEncrypted: string | null;
	readonly emailHash: string | null;
	readonly emailVerified?: boolean;
	readonly googleSubHash: string | null;
	readonly bio?: string;
	readonly avatarEmblem?: AvatarEmblemId;
	readonly accentPreset?: GameAccentPresetId;
	readonly preferences?: AccountPreferences;
	readonly ageConfirmedAt?: Date;
	readonly termsAcceptedAt?: Date;
	readonly deletionRequestedAt?: Date;
	readonly deletionRetryAt?: Date;
	readonly writeFence?: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
}

export type AuthTokenKind = 'verify_email' | 'reset_password';

export interface AuthTokenDoc {
	readonly _id: string;
	readonly tokenHash: string;
	readonly userId: string;
	readonly kind: AuthTokenKind;
	readonly targetEmailEncrypted?: string;
	readonly targetEmailHash?: string;
	readonly expiresAt: Date;
	readonly usedAt: Date | null;
	readonly createdAt: Date;
}

export interface SupportTicketDoc {
	readonly _id: string;
	readonly userId: string | null;
	readonly category: SupportCategory;
	readonly subject: string;
	readonly replyEmailEncrypted: string;
	readonly replyEmailHash: string;
	readonly message: string;
	readonly mailSent: boolean;
	readonly createdAt: Date;
}

export interface SessionDoc {
	readonly _id: string;
	readonly tokenHash: string;
	readonly userId: string;
	readonly expiresAt: Date;
	readonly createdAt: Date;
}

export interface RunTokenDoc {
	readonly _id: string;
	readonly runId: string;
	readonly userId: string;
	readonly gameSlug: string;
	readonly expiresAt: Date;
	readonly consumedAt: Date;
}

export interface RunTokenRepository {
	consumeRunIdOnce: (input: {
		readonly runId: string;
		readonly userId: string;
		readonly gameSlug: string;
		readonly expiresAt: Date;
	}) => Promise<boolean>;
	releaseRunId?: (runId: string) => Promise<void>;
}

export interface RateLimitDoc {
	readonly _id: string;
	readonly count: number;
	readonly windowStartMs: number;
	readonly expiresAt: Date;
}

export interface RateLimitResult {
	readonly allowed: boolean;
	readonly remaining: number;
	readonly retryAfterSec: number;
}

export interface RateLimitRepository {
	consumeSlot: (input: {
		readonly bucketKey: string;
		readonly limit: number;
		readonly windowMs: number;
		readonly nowMs: number;
	}) => Promise<RateLimitResult>;
}

export interface GlobalRankingBreakdown {
	readonly arcadePoints: number;
	readonly goldMedals?: number;
	readonly silverMedals?: number;
	readonly bronzeMedals?: number;
	readonly raceWins?: number;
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
	readonly perGameBreakdown?: Readonly<Record<string, GlobalRankingBreakdown>>;
	readonly gamesPlayed?: number;
	readonly updatedAt: Date;
}

export interface GameStateDoc {
	readonly revision?: number;
	readonly lastSaveRevision?: string;
	readonly preferenceWriters?: Readonly<Record<string, GamePreferenceWrite>>;
	readonly userId: string;
	readonly gameSlug: string;
	readonly schemaVersion: number;
	readonly resumeSummary: string;
	readonly metrics?: UnifiedGameMetrics;
	readonly state: Record<string, unknown>;
	readonly updatedAt: Date;
}

export interface GamePreferenceWrite {
	readonly revision: number;
	readonly streamId?: string;
}

export interface GameProgressWrite {
	readonly userId: string;
	readonly gameSlug: string;
	readonly streamId: string;
	readonly sequence: number;
	readonly counters: Readonly<Record<string, number>>;
}

export type GameStateSummary = Omit<GameStateDoc, 'state'>;

export type LeaderboardPeriodBucket = 'daily' | 'weekly';

export interface LeaderboardQueryOptions {
	readonly period?: LeaderboardPeriod;
	readonly bucketKey?: string;
	readonly cursor?: string | null;
}

export interface GlobalLeaderboardQueryOptions {
	readonly cursor?: string | null;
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
	readonly recentSubmissionIds?: readonly string[];
	readonly meta: Readonly<Record<string, string | number | boolean>>;
	readonly updatedAt: Date;
}

export interface GamePeriodScoreDoc extends GameScoreDoc {
	readonly period: LeaderboardPeriodBucket;
	readonly bucketKey: string;
	readonly expiresAt: Date;
}

export interface ScoreReceiptKey {
	readonly userId: string;
	readonly gameSlug: string;
	readonly submissionId: string;
}

export interface ScoreReceiptDoc extends ScoreReceiptKey {
	readonly boardKey: string;
	readonly isNewBest: boolean;
	readonly acceptedAt: Date;
	readonly dailyBucketKey: string;
	readonly weeklyBucketKey: string;
}

export interface ScoreTransactionScope {
	readonly games: UnifiedGameRepository;
	readonly rankings: GlobalLeaderboardRepository;
	readonly runTokens: RunTokenRepository;
	fenceUser: (userId: string) => Promise<void>;
	getReceipt: (key: ScoreReceiptKey) => Promise<ScoreReceiptDoc | null>;
	insertReceipt: (receipt: ScoreReceiptDoc) => Promise<void>;
}

export class InactiveAccountError extends Error {
	constructor() {
		super('Account is no longer active.');
	}
}

export interface AccountDeletionRepository {
	request: (userId: string) => Promise<boolean>;
	finishPending: () => Promise<{ readonly deleted: number; readonly pending: number }>;
}

export interface ScoreTransactionRepository {
	getReceipt: ScoreTransactionScope['getReceipt'];
	transact: <T>(write: (scope: ScoreTransactionScope) => Promise<T>) => Promise<T>;
}

export type DuplicateKeyField = 'handle' | 'email' | 'googleSub' | 'unknown';

export class DuplicateKeyError extends Error {
	constructor(public readonly field: DuplicateKeyField) {
		super(`Duplicate unique key violation (${field}).`);
		this.name = 'DuplicateKeyError';
	}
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
	deleteSessionsForUser?: (userId: string) => Promise<void>;
}

export interface ProfileUpdatePatch {
	readonly handle?: string;
	readonly handleLower?: string;
	readonly bio?: string;
	readonly avatarEmblem?: AvatarEmblemId;
	readonly accentPreset?: GameAccentPresetId;
	readonly preferences?: AccountPreferences;
	readonly emailEncrypted?: string | null;
	readonly emailHash?: string | null;
	readonly emailVerified?: boolean;
}

export interface GameFlagDoc {
	readonly _id: string;
	readonly slug: string;
	readonly enabled: boolean;
	readonly reason?: string;
	readonly updatedAt: Date;
}

export interface GameTelemetryDailyDoc {
	readonly _id: string;
	readonly gameSlug: string;
	readonly day: string;
	readonly starts?: number;
	readonly crashes?: number;
	readonly loadSamples?: number;
	readonly totalLoadMs?: number;
	readonly levelUps?: number;
	readonly purchases?: number;
	readonly unlocks?: number;
	readonly updatedAt: Date;
}

export interface AccountRawExportSnapshot {
	readonly user: UserDoc;
	readonly globalRanking: GlobalRankingDoc | null;
	readonly gameStates: readonly GameStateDoc[] | AsyncIterable<GameStateDoc>;
	readonly gameScores: readonly GameScoreDoc[] | AsyncIterable<GameScoreDoc>;
	readonly scoreReceipts: readonly ScoreReceiptDoc[] | AsyncIterable<ScoreReceiptDoc>;
	readonly progressWrites?: readonly GameProgressWrite[] | AsyncIterable<GameProgressWrite>;
	readonly supportTickets: readonly SupportTicketDoc[] | AsyncIterable<SupportTicketDoc>;
}

export interface AccountProfileRepository {
	updateProfile: (userId: string, patch: ProfileUpdatePatch) => Promise<UserDoc | null>;
	updatePasswordHash: (userId: string, passwordHash: string) => Promise<void>;
	cascadeHandleUpdate: (userId: string, handle: string) => Promise<void>;
	exportAccountData?: (userId: string) => Promise<AccountRawExportSnapshot | null>;
	deleteAccountCascade?: (userId: string, emailHash: string | null) => Promise<boolean>;
}

export interface AuthTokenRepository {
	createToken: (doc: AuthTokenDoc) => Promise<void>;
	invalidateUserTokens: (userId: string, kind: AuthTokenKind, now: Date) => Promise<void>;
	consumeValidToken: (
		tokenHash: string,
		kind: AuthTokenKind,
		now: Date
	) => Promise<AuthTokenDoc | null>;
}

export interface SupportTicketRepository {
	createTicket: (doc: SupportTicketDoc) => Promise<void>;
	markTicketMailSent: (id: string, sent: boolean) => Promise<void>;
}

export interface GlobalLeaderboardRepository {
	getUserRanking: (userId: string) => Promise<GlobalRankingDoc | null>;
	upsertRanking: (doc: GlobalRankingDoc, previousRevision: number | null) => Promise<boolean>;
	getTopRankings: (
		limit: number,
		options?: GlobalLeaderboardQueryOptions
	) => Promise<GlobalRankingRow[]>;
	getUserGlobalRank?: (userId: string) => Promise<GlobalPlayerRankSummary | null>;
}

export interface UnifiedGameRepository {
	getProgressWrite?: (
		userId: string,
		gameSlug: string,
		streamId: string
	) => Promise<GameProgressWrite | null>;
	saveProgressWrite?: (write: GameProgressWrite) => Promise<void>;
	getGameState: (userId: string, gameSlug: string) => Promise<GameStateDoc | null>;
	listUserGameStates: (userId: string) => Promise<GameStateSummary[]>;
	saveGameState: (doc: GameStateDoc, previousRevision: number | null) => Promise<boolean>;
	getUserScore: (
		userId: string,
		gameSlug: string,
		boardKey: string
	) => Promise<GameScoreDoc | null>;
	listUserGameScores: (userId: string, gameSlug: string) => Promise<GameScoreDoc[]>;
	upsertGameScore: (doc: GameScoreDoc, previousRevision: number | null) => Promise<boolean>;
	getUserPeriodScore?: (
		userId: string,
		gameSlug: string,
		boardKey: string,
		period: LeaderboardPeriodBucket,
		bucketKey: string
	) => Promise<GamePeriodScoreDoc | null>;
	upsertPeriodScore?: (
		doc: GamePeriodScoreDoc,
		previousRevision: number | null
	) => Promise<boolean>;
	getLeaderboard: (
		gameSlug: string,
		boardKey: string,
		limit: number,
		options?: LeaderboardQueryOptions
	) => Promise<GameScoreRow[]>;
	getPlayerRank?: (
		userId: string,
		gameSlug: string,
		boardKey: string,
		options?: { readonly period?: LeaderboardPeriod; readonly bucketKey?: string }
	) => Promise<PlayerRankSummary | null>;
}
