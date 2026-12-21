import { getServerConfig, type ServerAuthConfig } from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import { createMongoAccountDeletionRepository } from '#lib/server/repositories/mongo-account-deletion-repository.js';
import { writeForActiveAccount } from '#lib/server/repositories/mongo-account-write.js';
import {
	createMongoAuthTokenRepository,
	createMongoProfileRepository,
	createMongoSupportRepository
} from '#lib/server/repositories/mongo-account-repository.js';
import { createMongoGameRepository } from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoGlobalRepository } from '#lib/server/repositories/mongo-global-repository.js';
import { createMongoScoreTransactionRepository } from '#lib/server/repositories/mongo-score-transaction-repository.js';
import {
	createMongoRateLimitRepository,
	createMongoUserRepository
} from '#lib/server/repositories/mongo-user-repository.js';
import type {
	AccountDeletionRepository,
	AccountProfileRepository,
	AuthTokenRepository,
	GlobalLeaderboardRepository,
	RateLimitRepository,
	ScoreTransactionRepository,
	SupportTicketRepository,
	UnifiedGameRepository,
	UserRepository
} from '#lib/server/repositories/types.js';

export interface ServerRepositories {
	readonly config: ServerAuthConfig;
	readonly users: UserRepository;
	readonly profiles: AccountProfileRepository;
	readonly authTokens: AuthTokenRepository;
	readonly support: SupportTicketRepository;
	readonly globalLeaderboard: GlobalLeaderboardRepository;
	readonly games: UnifiedGameRepository;
	readonly scoreTransactions: ScoreTransactionRepository;
	readonly accountDeletions: AccountDeletionRepository;
	readonly writeGameState: <T>(
		userId: string,
		write: (games: UnifiedGameRepository) => Promise<T>
	) => Promise<T>;
	readonly rateLimits: RateLimitRepository;
}

const COOLDOWN_MS = 15_000;
const COOLDOWN_SYM = Symbol.for('side_quest_db_failure_cooldown');

interface FailureState {
	uri: string;
	failedAtMs: number;
}

export async function getServerRepositories(): Promise<ServerRepositories | null> {
	const config = getServerConfig();
	if (!config.mongoUri) return null;

	const g = globalThis as Record<symbol, FailureState | undefined>;
	const failure = g[COOLDOWN_SYM];
	const now = Date.now();
	if (failure && failure.uri === config.mongoUri && now - failure.failedAtMs < COOLDOWN_MS) {
		return null;
	}

	try {
		const cols = await getMongoCollections();
		if (!cols) return null;
		delete g[COOLDOWN_SYM];
		const accountDeletions = createMongoAccountDeletionRepository(cols);
		return {
			config,
			users: createMongoUserRepository(cols),
			profiles: createMongoProfileRepository(cols, accountDeletions),
			authTokens: createMongoAuthTokenRepository(cols),
			support: createMongoSupportRepository(cols),
			globalLeaderboard: createMongoGlobalRepository(cols),
			games: createMongoGameRepository(cols),
			scoreTransactions: createMongoScoreTransactionRepository(cols),
			accountDeletions,
			writeGameState: (userId, write) =>
				writeForActiveAccount(cols, userId, (session) =>
					write(createMongoGameRepository(cols, session))
				),
			rateLimits: createMongoRateLimitRepository(cols)
		};
	} catch (err) {
		g[COOLDOWN_SYM] = { uri: config.mongoUri, failedAtMs: now };
		console.error(
			'[SideQuest DB] Connection unavailable (retrying in 15s):',
			err instanceof Error ? err.message : err
		);
		return null;
	}
}
