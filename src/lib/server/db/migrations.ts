import { getGameServerPlugin } from '#lib/server/games/registry.js';
import {
	GLOBAL_RANKING_VERSION,
	type GameStateDoc,
	type GlobalRankingDoc
} from '#lib/server/repositories/types.js';
import { buildV2GlobalRankingPatch } from '#lib/server/db/ranking-migration.js';
import type { Collection } from 'mongodb';

export interface MigrationDatabaseTargets {
	readonly globalRankings: Collection<GlobalRankingDoc>;
	readonly gameStates: Collection<GameStateDoc>;
}

export interface MigrationReport {
	readonly dryRun: boolean;
	readonly matchedRankings: number;
	readonly upgradedRankings: number;
	readonly matchedGameStates: number;
	readonly backfilledMetrics: number;
}

/**
 * Idempotently upgrades legacy v1 `global_rankings` documents onto `GLOBAL_RANKING_VERSION` (2)
 * and backfills `metrics` onto legacy `game_states` documents.
 */
export async function migrateSideQuestDatabase(
	targets: MigrationDatabaseTargets,
	options: { readonly dryRun?: boolean; readonly now?: Date } = {}
): Promise<MigrationReport> {
	const dryRun = options.dryRun === true;
	const now = options.now ?? new Date();

	const legacyRankings = targets.globalRankings.find(
		{
			$or: [
				{ rankingVersion: { $exists: false } },
				{ rankingVersion: { $lt: GLOBAL_RANKING_VERSION } }
			]
		},
		{ batchSize: 64, ...(dryRun ? { projection: { _id: 1 } } : {}) }
	);
	let matchedRankings = 0;
	let upgradedRankings = 0;
	for await (const doc of legacyRankings) {
		matchedRankings++;
		if (dryRun) continue;
		const patch = buildV2GlobalRankingPatch(doc, now);
		const result = await targets.globalRankings.updateOne(
			{
				_id: doc._id,
				userId: doc.userId,
				rankingVersion: doc.rankingVersion ?? { $exists: false },
				revision: doc.revision ?? { $exists: false }
			},
			{ $set: patch }
		);
		upgradedRankings += result.modifiedCount;
	}

	const legacyStates = targets.gameStates.find(
		{ metrics: { $exists: false } },
		{ batchSize: 32, ...(dryRun ? { projection: { _id: 1 } } : {}) }
	);
	let matchedGameStates = 0;
	let backfilledMetrics = 0;
	for await (const st of legacyStates) {
		matchedGameStates++;
		if (dryRun) continue;
		const plugin = await getGameServerPlugin(st.gameSlug);
		const metrics = plugin?.extractMetrics?.(st.state);
		if (!metrics) continue;
		const result = await targets.gameStates.updateOne(
			{
				_id: st._id,
				userId: st.userId,
				gameSlug: st.gameSlug,
				metrics: { $exists: false },
				revision: st.revision ?? { $exists: false },
				updatedAt: st.updatedAt
			},
			{ $set: { metrics } }
		);
		backfilledMetrics += result.modifiedCount;
	}
	return {
		dryRun,
		matchedRankings,
		upgradedRankings,
		matchedGameStates,
		backfilledMetrics
	};
}
