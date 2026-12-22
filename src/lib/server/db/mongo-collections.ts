import type { Collection, Db } from 'mongodb';
import type {
	AuthTokenDoc,
	GameFlagDoc,
	GamePeriodScoreDoc,
	GameProgressWrite,
	GameScoreDoc,
	GameStateDoc,
	GameTelemetryDailyDoc,
	GlobalRankingDoc,
	RateLimitDoc,
	RunTokenDoc,
	ScoreReceiptDoc,
	SessionDoc,
	SupportTicketDoc,
	UserDoc
} from '#lib/server/repositories/types.js';

export interface SideQuestCollections {
	readonly db: Db;
	readonly users: Collection<UserDoc>;
	readonly sessions: Collection<SessionDoc>;
	readonly authTokens: Collection<AuthTokenDoc>;
	readonly supportTickets: Collection<SupportTicketDoc>;
	readonly globalRankings: Collection<GlobalRankingDoc>;
	readonly gameStates: Collection<GameStateDoc>;
	readonly gameScores: Collection<GameScoreDoc>;
	readonly gamePeriodScores: Collection<GamePeriodScoreDoc>;
	readonly runTokens: Collection<RunTokenDoc>;
	readonly scoreReceipts: Collection<ScoreReceiptDoc>;
	readonly progressWrites: Collection<GameProgressWrite>;
	readonly rateLimits: Collection<RateLimitDoc>;
	readonly gameFlags: Collection<GameFlagDoc>;
	readonly gameTelemetryDaily: Collection<GameTelemetryDailyDoc>;
}

export function bindMongoCollections(db: Db): SideQuestCollections {
	return {
		db,
		users: db.collection<UserDoc>('users'),
		sessions: db.collection<SessionDoc>('sessions'),
		authTokens: db.collection<AuthTokenDoc>('auth_tokens'),
		supportTickets: db.collection<SupportTicketDoc>('support_tickets'),
		globalRankings: db.collection<GlobalRankingDoc>('global_rankings'),
		gameStates: db.collection<GameStateDoc>('game_states'),
		gameScores: db.collection<GameScoreDoc>('game_scores'),
		gamePeriodScores: db.collection<GamePeriodScoreDoc>('game_period_scores'),
		runTokens: db.collection<RunTokenDoc>('run_tokens'),
		scoreReceipts: db.collection<ScoreReceiptDoc>('score_receipts'),
		progressWrites: db.collection<GameProgressWrite>('game_progress_writes'),
		rateLimits: db.collection<RateLimitDoc>('rate_limits'),
		gameFlags: db.collection<GameFlagDoc>('game_flags'),
		gameTelemetryDaily: db.collection<GameTelemetryDailyDoc>('game_telemetry_daily')
	};
}
