import type { PublicUser } from '#lib/platform/leaderboard/types.js';
import type { SideQuestCollections } from '#lib/server/db/mongo-collections.js';
import { issueRunToken } from '#lib/server/games/anti-cheat.js';
import { createMongoGameRepository } from '#lib/server/repositories/mongo-game-repository.js';
import { createMongoScoreTransactionRepository } from '#lib/server/repositories/mongo-score-transaction-repository.js';

export async function seedAccount(cols: SideQuestCollections, userId: string): Promise<void> {
	const now = new Date();
	await cols.users.insertOne({
		_id: userId,
		handle: userId,
		handleLower: userId,
		passwordHash: null,
		authProvider: 'local',
		emailEncrypted: null,
		emailHash: null,
		googleSubHash: null,
		createdAt: now,
		updatedAt: now
	});
}

export async function scoreAttempt(cols: SideQuestCollections, label: string, nowMs: number) {
	const user: PublicUser = {
		id: `audit-${label}`,
		handle: 'AuditDriver',
		authProvider: 'local',
		hasEmail: false
	};
	await seedAccount(cols, user.id);
	const gameSlug = 'kerb-racing';
	const boardKey = 'club-circuit:race';
	const secret = 'local-audit-run-token-fixture-secret';
	return {
		transactions: createMongoScoreTransactionRepository(cols),
		games: createMongoGameRepository(cols),
		user,
		gameSlug,
		submission: {
			submissionId: 'audit-submission-id',
			boardKey,
			direction: 'asc',
			value: 20_500,
			runToken: issueRunToken(user.id, gameSlug, secret, nowMs - 90_000, undefined, boardKey),
			meta: { trackId: 'club-circuit', mode: 'race', carId: 'gt3', playerPosition: 1 }
		},
		antiCheat: { secret, requireRunToken: true, nowMs }
	};
}
