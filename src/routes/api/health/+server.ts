import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerConfig } from '#lib/server/config/env.js';
import { pingMongoDatabase } from '#lib/server/db/mongo.js';

export const GET: RequestHandler = async () => {
	const config = getServerConfig();
	const db = await pingMongoDatabase(2000);
	const ok = db !== 'unreachable';

	return json(
		{
			ok,
			db,
			version: config.appVersion ?? '0.0.1',
			timestamp: new Date().toISOString()
		},
		{
			status: ok ? 200 : 503,
			headers: { 'Cache-Control': 'no-store' }
		}
	);
};
