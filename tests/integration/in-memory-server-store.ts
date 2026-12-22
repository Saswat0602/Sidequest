import type {
	GameScoreRow,
	GlobalPlayerRankSummary,
	GlobalRankingRow,
	LeaderboardPeriod,
	PlayerRankSummary
} from '#lib/platform/leaderboard/types.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type { ServerRepositories } from '#lib/server/db/container.js';
import type { MailMessage, MailSender, MailSendResult } from '#lib/server/email/mailer.js';
import {
	GLOBAL_RANKING_VERSION,
	InactiveAccountError,
	type AuthTokenDoc,
	type GameFlagDoc,
	type GamePeriodScoreDoc,
	type GameProgressWrite,
	type GameScoreDoc,
	type GameStateDoc,
	type GameTelemetryDailyDoc,
	type GlobalLeaderboardRepository,
	type GlobalRankingDoc,
	type RunTokenDoc,
	type RunTokenRepository,
	type ScoreReceiptDoc,
	type ScoreReceiptKey,
	type ScoreTransactionScope,
	type SessionDoc,
	type SupportTicketDoc,
	type UnifiedGameRepository,
	type UserDoc
} from '#lib/server/repositories/types.js';
import {
	decodeGameScoreCursor,
	decodeGlobalRankingCursor
} from '#lib/server/services/game-sync-validation.js';
import {
	createInMemoryAuthAndSupportRepos,
	createInMemoryProfileRepo,
	createInMemoryUsersRepo
} from './in-memory-auth-repos.js';

export interface CapturedEmail {
	readonly to: string;
	readonly subject: string;
	readonly text: string;
	readonly html: string;
}

export type MutableServerAuthConfig = {
	-readonly [K in keyof ServerAuthConfig]: ServerAuthConfig[K];
};

export interface InMemoryServerStore {
	readonly config: MutableServerAuthConfig;
	readonly usersMap: Map<string, UserDoc>;
	readonly sessionsMap: Map<string, SessionDoc>;
	readonly authTokensMap: Map<string, AuthTokenDoc>;
	readonly supportTicketsMap: Map<string, SupportTicketDoc>;
	readonly globalRankingsMap: Map<string, GlobalRankingDoc>;
	readonly gameStatesMap: Map<string, GameStateDoc>;
	readonly gameScoresMap: Map<string, GameScoreDoc>;
	readonly gamePeriodScoresMap: Map<string, GamePeriodScoreDoc>;
	readonly runTokensMap: Map<string, RunTokenDoc>;
	readonly rateLimitsMap: Map<string, { count: number; expiresAtMs: number }>;
	readonly gameFlagsMap: Map<string, GameFlagDoc>;
	readonly telemetryDailyMap: Map<string, GameTelemetryDailyDoc>;
	readonly sentEmails: CapturedEmail[];
	readonly mailer: MailSender;
	readonly repositories: ServerRepositories;
	readonly reset: () => void;
}

function snapshotMap<K, V>(map: Map<K, V>): () => void {
	const copy = new Map(map);
	return () => {
		map.clear();
		for (const [key, value] of copy) map.set(key, value);
	};
}

function receiptKey(key: ScoreReceiptKey): string {
	return JSON.stringify([key.userId, key.gameSlug, key.submissionId]);
}

function compareGlobalDocs(a: GlobalRankingDoc, b: GlobalRankingDoc): number {
	if (a.arcadePoints !== b.arcadePoints) return b.arcadePoints - a.arcadePoints;
	if (a.raceWins !== b.raceWins) return b.raceWins - a.raceWins;
	return a.updatedAt.getTime() - b.updatedAt.getTime();
}

function compareScoreDocs(a: GameScoreDoc, b: GameScoreDoc): number {
	if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
	return a.updatedAt.getTime() - b.updatedAt.getTime();
}

function mapGlobalRow(doc: GlobalRankingDoc, rank: number): GlobalRankingRow {
	return {
		rank,
		userId: doc.userId,
		handle: doc.handle,
		arcadePoints: doc.arcadePoints,
		goldMedals: doc.goldMedals,
		silverMedals: doc.silverMedals,
		bronzeMedals: doc.bronzeMedals,
		raceWins: doc.raceWins,
		gamesPlayed: doc.gamesPlayed ?? (doc.arcadePoints > 0 ? 1 : 0),
		updatedAt: doc.updatedAt.toISOString()
	};
}

function mapScoreRow(doc: GameScoreDoc, rank: number): GameScoreRow {
	return {
		rank,
		userId: doc.userId,
		handle: doc.handle,
		gameSlug: doc.gameSlug,
		boardKey: doc.boardKey,
		direction: doc.direction,
		value: doc.value,
		formattedValue: doc.formattedValue,
		meta: doc.meta,
		updatedAt: doc.updatedAt.toISOString()
	};
}

function writeRevisioned<T extends { readonly revision?: number }>(
	map: Map<string, T>,
	key: string,
	doc: T,
	previousRevision: number | null
): boolean {
	const existing = map.get(key);
	if (previousRevision === null) {
		if (existing) return false;
	} else if (!existing || (existing.revision ?? 0) !== previousRevision) {
		return false;
	}
	map.set(key, doc);
	return true;
}

function filterScoreCollection(
	gameScoresMap: Map<string, GameScoreDoc>,
	gamePeriodScoresMap: Map<string, GamePeriodScoreDoc>,
	gameSlug: string,
	boardKey: string,
	period: LeaderboardPeriod = 'all-time',
	bucketKey?: string
): GameScoreDoc[] {
	const rawDocs =
		period === 'all-time'
			? Array.from(gameScoresMap.values()).filter(
					(s) => s.gameSlug === gameSlug && s.boardKey === boardKey
				)
			: Array.from(gamePeriodScoresMap.values()).filter(
					(s) =>
						s.gameSlug === gameSlug &&
						s.boardKey === boardKey &&
						s.period === period &&
						s.bucketKey === bucketKey
				);
	return rawDocs.sort(compareScoreDocs);
}

function createGlobalRepo(
	globalRankingsMap: Map<string, GlobalRankingDoc>
): GlobalLeaderboardRepository {
	const listSorted = () =>
		Array.from(globalRankingsMap.values())
			.filter((d) => (d.rankingVersion ?? 1) === GLOBAL_RANKING_VERSION && d.arcadePoints > 0)
			.sort(compareGlobalDocs);

	return {
		getUserRanking: (userId) => Promise.resolve(globalRankingsMap.get(userId) ?? null),
		upsertRanking: (doc, previousRevision) =>
			Promise.resolve(
				writeRevisioned(
					globalRankingsMap,
					doc.userId,
					{ ...doc, rankingVersion: doc.rankingVersion ?? GLOBAL_RANKING_VERSION },
					previousRevision
				)
			),
		getTopRankings: (limit, options) => {
			const sorted = listSorted();
			const decoded = decodeGlobalRankingCursor(options?.cursor);
			const cursor = decoded.ok ? decoded.data : null;
			const filtered = cursor
				? sorted.filter(
						(d) =>
							d.arcadePoints < cursor.arcadePoints ||
							(d.arcadePoints === cursor.arcadePoints && d.raceWins < cursor.raceWins) ||
							(d.arcadePoints === cursor.arcadePoints &&
								d.raceWins === cursor.raceWins &&
								d.updatedAt.getTime() > cursor.updatedAtMs)
					)
				: sorted;
			return Promise.resolve(filtered.slice(0, limit).map((d, idx) => mapGlobalRow(d, idx + 1)));
		},
		getUserGlobalRank: (userId): Promise<GlobalPlayerRankSummary | null> => {
			const sorted = listSorted();
			const idx = sorted.findIndex((d) => d.userId === userId);
			return Promise.resolve(
				idx < 0 ? null : { rank: idx + 1, arcadePoints: sorted[idx].arcadePoints }
			);
		}
	};
}

function createGamesRepo(
	gameStatesMap: Map<string, GameStateDoc>,
	gameScoresMap: Map<string, GameScoreDoc>,
	gamePeriodScoresMap: Map<string, GamePeriodScoreDoc>,
	progressWrites: Map<string, GameProgressWrite>
): UnifiedGameRepository {
	return {
		getProgressWrite: (userId, gameSlug, streamId) =>
			Promise.resolve(progressWrites.get(`${userId}:${gameSlug}:${streamId}`) ?? null),
		saveProgressWrite: (write) => {
			progressWrites.set(`${write.userId}:${write.gameSlug}:${write.streamId}`, write);
			return Promise.resolve();
		},
		getGameState: (userId, gameSlug) =>
			Promise.resolve(gameStatesMap.get(`${userId}:${gameSlug}`) ?? null),
		listUserGameStates: (userId) =>
			Promise.resolve(
				Array.from(gameStatesMap.values())
					.filter((doc) => doc.userId === userId)
					.map(({ state: _omitted, ...summary }) => {
						void _omitted;
						return summary;
					})
			),
		saveGameState: (doc, previousRevision) =>
			Promise.resolve(
				writeRevisioned(gameStatesMap, `${doc.userId}:${doc.gameSlug}`, doc, previousRevision)
			),
		getUserScore: (userId, gameSlug, boardKey) =>
			Promise.resolve(gameScoresMap.get(`${userId}:${gameSlug}:${boardKey}`) ?? null),
		listUserGameScores: (userId, gameSlug) =>
			Promise.resolve(
				Array.from(gameScoresMap.values()).filter(
					(s) => s.userId === userId && s.gameSlug === gameSlug
				)
			),
		upsertGameScore: (doc, previousRevision) =>
			Promise.resolve(
				writeRevisioned(
					gameScoresMap,
					`${doc.userId}:${doc.gameSlug}:${doc.boardKey}`,
					doc,
					previousRevision
				)
			),
		getUserPeriodScore: (userId, gameSlug, boardKey, period, bucketKey) =>
			Promise.resolve(
				gamePeriodScoresMap.get(`${gameSlug}:${boardKey}:${period}:${bucketKey}:${userId}`) ?? null
			),
		upsertPeriodScore: (doc, previousRevision) =>
			Promise.resolve(
				writeRevisioned(
					gamePeriodScoresMap,
					`${doc.gameSlug}:${doc.boardKey}:${doc.period}:${doc.bucketKey}:${doc.userId}`,
					doc,
					previousRevision
				)
			),
		getLeaderboard: (gameSlug, boardKey, limit, options) => {
			const sorted = filterScoreCollection(
				gameScoresMap,
				gamePeriodScoresMap,
				gameSlug,
				boardKey,
				options?.period,
				options?.bucketKey
			);
			const decoded = decodeGameScoreCursor(options?.cursor);
			const cursor = decoded.ok ? decoded.data : null;
			const filtered = cursor
				? sorted.filter(
						(d) =>
							d.sortKey > cursor.sortKey ||
							(d.sortKey === cursor.sortKey && d.updatedAt.getTime() > cursor.updatedAtMs)
					)
				: sorted;
			return Promise.resolve(filtered.slice(0, limit).map((d, idx) => mapScoreRow(d, idx + 1)));
		},
		getPlayerRank: (userId, gameSlug, boardKey, options): Promise<PlayerRankSummary | null> => {
			const sorted = filterScoreCollection(
				gameScoresMap,
				gamePeriodScoresMap,
				gameSlug,
				boardKey,
				options?.period,
				options?.bucketKey
			);
			const idx = sorted.findIndex((d) => d.userId === userId);
			if (idx < 0) return Promise.resolve(null);
			const own = sorted[idx];
			return Promise.resolve({
				rank: idx + 1,
				value: own.value,
				formattedValue: own.formattedValue,
				updatedAt: own.updatedAt.toISOString()
			});
		}
	};
}

function createRunTokenRepo(runTokensMap: Map<string, RunTokenDoc>): RunTokenRepository {
	return {
		consumeRunIdOnce: (input) => {
			if (runTokensMap.has(input.runId)) return Promise.resolve(false);
			runTokensMap.set(input.runId, {
				_id: input.runId,
				runId: input.runId,
				userId: input.userId,
				gameSlug: input.gameSlug,
				expiresAt: input.expiresAt,
				consumedAt: new Date()
			});
			return Promise.resolve(true);
		},
		releaseRunId: (runId) => {
			runTokensMap.delete(runId);
			return Promise.resolve();
		}
	};
}

export function createInMemoryServerStore(
	initialConfig?: Partial<ServerAuthConfig>
): InMemoryServerStore {
	const config: MutableServerAuthConfig = {
		mongoUri: 'mongodb://127.0.0.1:27017/side_quest_integration',
		mongoDbName: 'side_quest_integration',
		sessionSecret: 'integration-session-secret-0123456789abcd',
		encryptionKey: 'integration-encryption-key-0123456789abcd',
		googleClientId: '',
		googleClientSecret: '',
		smtp: {
			host: 'smtp.integration.test',
			port: 587,
			user: 'support@sidequest.test',
			pass: 'test-pass',
			from: 'noreply@sidequest.test'
		},
		appVersion: '0.0.1-int',
		disabledGames: [],
		...initialConfig
	};

	const usersMap = new Map<string, UserDoc>();
	const sessionsMap = new Map<string, SessionDoc>();
	const authTokensMap = new Map<string, AuthTokenDoc>();
	const supportTicketsMap = new Map<string, SupportTicketDoc>();
	const globalRankingsMap = new Map<string, GlobalRankingDoc>();
	const gameStatesMap = new Map<string, GameStateDoc>();
	const gameScoresMap = new Map<string, GameScoreDoc>();
	const gamePeriodScoresMap = new Map<string, GamePeriodScoreDoc>();
	const runTokensMap = new Map<string, RunTokenDoc>();
	const scoreReceiptsMap = new Map<string, ScoreReceiptDoc>();
	const progressWrites = new Map<string, GameProgressWrite>();
	const rateLimitsMap = new Map<string, { count: number; expiresAtMs: number }>();
	const gameFlagsMap = new Map<string, GameFlagDoc>();
	const telemetryDailyMap = new Map<string, GameTelemetryDailyDoc>();
	const sentEmails: CapturedEmail[] = [];

	const mailer: MailSender = {
		send: (mail: MailMessage): Promise<MailSendResult> => {
			sentEmails.push({ to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
			return Promise.resolve({ sent: true });
		}
	};

	const { authTokens, support, rateLimits } = createInMemoryAuthAndSupportRepos(
		authTokensMap,
		supportTicketsMap,
		rateLimitsMap
	);
	const scoreScope: ScoreTransactionScope = {
		rankings: createGlobalRepo(globalRankingsMap),
		games: createGamesRepo(gameStatesMap, gameScoresMap, gamePeriodScoresMap, progressWrites),
		runTokens: createRunTokenRepo(runTokensMap),
		fenceUser: (userId) =>
			usersMap.has(userId) ? Promise.resolve() : Promise.reject(new InactiveAccountError()),
		getReceipt: (key) => Promise.resolve(scoreReceiptsMap.get(receiptKey(key)) ?? null),
		insertReceipt: (receipt) => {
			scoreReceiptsMap.set(receiptKey(receipt), receipt);
			return Promise.resolve();
		}
	};

	const repositories: ServerRepositories = {
		config,
		users: createInMemoryUsersRepo(usersMap, sessionsMap),
		profiles: createInMemoryProfileRepo({
			usersMap,
			sessionsMap,
			authTokensMap,
			supportTicketsMap,
			globalRankingsMap,
			gameStatesMap,
			gameScoresMap,
			gamePeriodScoresMap,
			runTokensMap,
			scoreReceiptsMap,
			progressWrites,
			rateLimitsMap
		}),
		authTokens,
		support,
		globalLeaderboard: scoreScope.rankings,
		games: scoreScope.games,
		accountDeletions: {
			request: (userId) => Promise.resolve(usersMap.delete(userId)),
			finishPending: () => Promise.resolve({ deleted: 0, pending: 0 })
		},
		async writeGameState(userId, write) {
			await scoreScope.fenceUser(userId);
			return write(scoreScope.games);
		},
		scoreTransactions: {
			getReceipt: scoreScope.getReceipt,
			async transact(write) {
				const restore = [
					snapshotMap(globalRankingsMap),
					snapshotMap(gameStatesMap),
					snapshotMap(gameScoresMap),
					snapshotMap(gamePeriodScoresMap),
					snapshotMap(runTokensMap),
					snapshotMap(scoreReceiptsMap)
				];
				try {
					return await write(scoreScope);
				} catch (error: unknown) {
					for (const rollback of restore) rollback();
					throw error;
				}
			}
		},
		rateLimits
	};

	const reset = (): void => {
		usersMap.clear();
		sessionsMap.clear();
		authTokensMap.clear();
		supportTicketsMap.clear();
		globalRankingsMap.clear();
		gameStatesMap.clear();
		gameScoresMap.clear();
		gamePeriodScoresMap.clear();
		runTokensMap.clear();
		scoreReceiptsMap.clear();
		progressWrites.clear();
		rateLimitsMap.clear();
		gameFlagsMap.clear();
		telemetryDailyMap.clear();
		sentEmails.length = 0;
	};

	return {
		config,
		usersMap,
		sessionsMap,
		authTokensMap,
		supportTicketsMap,
		globalRankingsMap,
		gameStatesMap,
		gameScoresMap,
		gamePeriodScoresMap,
		runTokensMap,
		rateLimitsMap,
		gameFlagsMap,
		telemetryDailyMap,
		sentEmails,
		mailer,
		repositories,
		reset
	};
}
