import { getServerConfig, type ServerAuthConfig } from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import { createMongoGameRepository } from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoGlobalRepository } from '#lib/server/repositories/mongo-global-repository.js';
import { createMongoKerbRepository } from '#lib/server/repositories/mongo-kerb-repository.js';
import { createMongoUserRepository } from '#lib/server/repositories/mongo-user-repository.js';
import type {
	GlobalLeaderboardRepository,
	KerbRacingRepository,
	UnifiedGameRepository,
	UserRepository
} from '#lib/server/repositories/types.js';

export interface ServerRepositories {
	readonly config: ServerAuthConfig;
	readonly users: UserRepository;
	readonly globalLeaderboard: GlobalLeaderboardRepository;
	readonly games: UnifiedGameRepository;
	readonly kerbRacing: KerbRacingRepository;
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
			globalLeaderboard: createMongoGlobalRepository(cols),
			games: createMongoGameRepository(cols),
			kerbRacing: createMongoKerbRepository(cols)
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
