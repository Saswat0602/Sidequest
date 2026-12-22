import type { FullConfig } from '@playwright/test';
import { MongoClient } from 'mongodb';

export default async function disposeDatabase(config: FullConfig): Promise<void> {
	const database: unknown = config.metadata.testMongoDatabase;
	const uri = process.env.TEST_MONGODB_URI?.trim();
	if (!uri || typeof database !== 'string' || !/^side_quest_e2e_[a-f0-9]{32}$/.test(database)) {
		throw new Error('Expected the generated Playwright database and explicit test URI.');
	}

	const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 });
	try {
		await client.db(database).dropDatabase({ timeoutMS: 5_000 });
	} finally {
		await client.close();
	}
}
