import { existsSync } from 'node:fs';
import { createJiti } from 'jiti';
import { MongoClient } from 'mongodb';
import { ensureSideQuestIndexes } from '../src/lib/server/db/index-specs.js';
import { TARGET_GLOBAL_RANKING_VERSION } from '../src/lib/server/db/ranking-migration.js';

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
		const runtime = createJiti(import.meta.url);
		const { migrateSideQuestDatabase } = await runtime.import<
			typeof import('../src/lib/server/db/migrations.js')
		>('../src/lib/server/db/migrations.ts');
		if (!dryRun) await ensureSideQuestIndexes(db);
		const report = await migrateSideQuestDatabase(
			{
				globalRankings: db.collection('global_rankings'),
				gameStates: db.collection('game_states')
			},
			{ dryRun }
		);
		console.log('[SideQuest Migrate]', JSON.stringify(report));
	} finally {
		await client.close();
	}
}

await main();
