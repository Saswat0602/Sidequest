import { getServerConfig, type ServerAuthConfig } from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import { createMongoGlobalRepository } from '#lib/server/repositories/mongo-global-repository.js';
import { createMongoKerbRepository } from '#lib/server/repositories/mongo-kerb-repository.js';
import { createMongoUserRepository } from '#lib/server/repositories/mongo-user-repository.js';
import type {
	GlobalLeaderboardRepository,
	KerbRacingRepository,
	UserRepository
} from '#lib/server/repositories/types.js';

export interface ServerRepositories {
	readonly config: ServerAuthConfig;
	readonly users: UserRepository;
	readonly globalLeaderboard: GlobalLeaderboardRepository;
	readonly kerbRacing: KerbRacingRepository;
}

export async function getServerRepositories(): Promise<ServerRepositories | null> {
	const config = getServerConfig();
	if (!config.mongoUri) return null;

	try {
		const cols = await getMongoCollections();
		if (!cols) return null;
		return {
			config,
			users: createMongoUserRepository(cols),
			globalLeaderboard: createMongoGlobalRepository(cols),
			kerbRacing: createMongoKerbRepository(cols)
		};
	} catch (err) {
		console.error(
			'[SideQuest DB] Connection unavailable:',
			err instanceof Error ? err.message : err
		);
		return null;
	}
}
