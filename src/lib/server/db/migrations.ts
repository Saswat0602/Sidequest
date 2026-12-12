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

	const legacyRankings = await targets.globalRankings
		.find({
			$or: [
				{ rankingVersion: { $exists: false } },
				{ rankingVersion: { $lt: GLOBAL_RANKING_VERSION } }
			]
		})
		.toArray();

	let upgradedRankings = 0;
	if (!dryRun) {
		for (const doc of legacyRankings) {
			const patch = buildV2GlobalRankingPatch(doc, now);
			const res = await targets.globalRankings.updateOne(
				{ userId: doc.userId, rankingVersion: doc.rankingVersion ?? { $exists: false } },
				{ $set: patch }
			);
			if (res.modifiedCount > 0) upgradedRankings += 1;
		}
	}

	const legacyStates = await targets.gameStates.find({ metrics: { $exists: false } }).toArray();
	let backfilledMetrics = 0;
	if (!dryRun) {
		for (const st of legacyStates) {
			const plugin = await getGameServerPlugin(st.gameSlug);
			const metrics = plugin?.extractMetrics?.(st.state);
			if (!metrics) continue;
			const res = await targets.gameStates.updateOne(
				{ userId: st.userId, gameSlug: st.gameSlug, metrics: { $exists: false } },
				{ $set: { metrics } }
			);
			if (res.modifiedCount > 0) backfilledMetrics += 1;
		}
	}

	return {
		dryRun,
		matchedRankings: legacyRankings.length,
		upgradedRankings,
		matchedGameStates: legacyStates.length,
		backfilledMetrics
	};
}
