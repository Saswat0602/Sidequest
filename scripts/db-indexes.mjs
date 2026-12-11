import { existsSync } from 'node:fs';
import { MongoClient } from 'mongodb';
import { ensureSideQuestIndexes, SIDEQUEST_INDEX_SPECS } from '../src/lib/server/db/index-specs.js';

function loadLocalEnvIfNeeded() {
	if (!process.env.MONGODB_URI && existsSync('.env') && typeof process.loadEnvFile === 'function') {
		process.loadEnvFile('.env');
	}
}

async function main() {
	const dryRun = process.argv.includes('--dry-run');
	if (dryRun) {
		/** @type {Map<string, number>} */
		const grouped = new Map();
		for (const spec of SIDEQUEST_INDEX_SPECS) {
			grouped.set(spec.collection, (grouped.get(spec.collection) ?? 0) + 1);
		}
		console.log(
			`[SideQuest DB] Dry-run verified ${SIDEQUEST_INDEX_SPECS.length} indexes across ${grouped.size} collections:`
		);
		for (const [collection, count] of grouped.entries()) {
			console.log(`  - ${collection}: ${count}`);
		}
		return;
	}

	loadLocalEnvIfNeeded();
	const mongoUri = (process.env.MONGODB_URI ?? '').trim();
	const mongoDbName = (process.env.MONGODB_DB_NAME ?? '').trim() || 'side_quest';
	if (!mongoUri) {
		console.error('[SideQuest DB] Missing MONGODB_URI environment variable.');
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
		const summary = await ensureSideQuestIndexes(db);
		console.log(
			`[SideQuest DB] Synced ${summary.indexCount} indexes across ${summary.collectionCount} collections in database "${mongoDbName}".`
		);
	} finally {
		await client.close();
	}
}

await main();
