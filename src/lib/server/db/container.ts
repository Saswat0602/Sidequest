import { getServerConfig, type ServerAuthConfig } from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import {
	createMongoAuthTokenRepository,
	createMongoProfileRepository,
	createMongoSupportRepository
} from '#lib/server/repositories/mongo-account-repository.js';
import {
	createMongoGameRepository,
	createMongoRunTokenRepository
} from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoGlobalRepository } from '#lib/server/repositories/mongo-global-repository.js';
import {
	createMongoRateLimitRepository,
	createMongoUserRepository
} from '#lib/server/repositories/mongo-user-repository.js';
import type {
	AccountProfileRepository,
	AuthTokenRepository,
	GlobalLeaderboardRepository,
	RateLimitRepository,
	RunTokenRepository,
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
	readonly runTokens: RunTokenRepository;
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
		return {
			config,
			users: createMongoUserRepository(cols),
			profiles: createMongoProfileRepository(cols),
			authTokens: createMongoAuthTokenRepository(cols),
			support: createMongoSupportRepository(cols),
			globalLeaderboard: createMongoGlobalRepository(cols),
			games: createMongoGameRepository(cols),
			runTokens: createMongoRunTokenRepository(cols),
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
