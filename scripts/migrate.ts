import { existsSync } from 'node:fs';
import { MongoClient } from 'mongodb';
import { ensureSideQuestIndexes } from '../src/lib/server/db/index-specs.js';
import {
	buildV2GlobalRankingPatch,
	TARGET_GLOBAL_RANKING_VERSION
} from '../src/lib/server/db/ranking-migration.js';

function loadLocalEnvIfNeeded(): void {
	if (!process.env.MONGODB_URI && existsSync('.env') && typeof process.loadEnvFile === 'function') {
		process.loadEnvFile('.env');
	}
}

async function main(): Promise<void> {
	const dryRun = process.argv.includes('--dry-run');
	loadLocalEnvIfNeeded();

	const mongoUri = (process.env.MONGODB_URI ?? '').trim();
	const mongoDbName = (process.env.MONGODB_DB_NAME ?? '').trim() || 'side_quest';
	if (!mongoUri) {
		if (dryRun) {
			console.log(
				`[SideQuest Migrate] Dry-run ready (target global_rankings v${TARGET_GLOBAL_RANKING_VERSION}; set MONGODB_URI to inspect live documents).`
			);
			return;
		}
		console.error('[SideQuest Migrate] Missing MONGODB_URI environment variable.');
		process.exitCode = 1;
		return;
	}

	const client = new MongoClient(mongoUri, {
		maxPoolSize: 2,
		connectTimeoutMS: 5_000,
		serverSelectionTimeoutMS: 5_000
	});

	try {
		await client.connect();
		const db = client.db(mongoDbName);
		const rankingsCol = db.collection<Record<string, unknown>>('global_rankings');
		const legacyRankings = await rankingsCol
			.find({
				$or: [
					{ rankingVersion: { $exists: false } },
					{ rankingVersion: { $lt: TARGET_GLOBAL_RANKING_VERSION } }
				]
			})
			.toArray();

		let upgradedCount = 0;
		if (!dryRun) {
			await ensureSideQuestIndexes(db);
			const now = new Date();
			for (const doc of legacyRankings) {
				const patch = buildV2GlobalRankingPatch(doc, now);
				const res = await rankingsCol.updateOne(
					{
						userId: doc.userId,
						rankingVersion: doc.rankingVersion ?? { $exists: false }
					},
					{ $set: patch }
				);
				if (res.modifiedCount > 0) upgradedCount += 1;
			}
		}

		console.log(
			dryRun
				? `[SideQuest Migrate] Dry-run found ${legacyRankings.length} legacy global_rankings documents below v${TARGET_GLOBAL_RANKING_VERSION}.`
				: `[SideQuest Migrate] Upgraded ${upgradedCount}/${legacyRankings.length} global_rankings documents to v${TARGET_GLOBAL_RANKING_VERSION} in "${mongoDbName}".`
		);
	} finally {
		await client.close();
	}
}

await main();
