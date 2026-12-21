import { timingSafeEqual } from 'node:crypto';
import { CRON_SECRET } from '$app/env/private';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerRepositories } from '#lib/server/db/container.js';

export const GET: RequestHandler = async ({ request }) => {
	const headers = { 'Cache-Control': 'no-store' };
	const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
	const provided = Buffer.from(request.headers.get('Authorization') ?? '');
	if (
		CRON_SECRET.length < 16 ||
		expected.length !== provided.length ||
		!timingSafeEqual(expected, provided)
	) {
		return json({ error: 'Unauthorized.' }, { status: 401, headers });
	}
	const repos = await getServerRepositories();
	if (!repos) return json({ error: 'Database temporarily unavailable.' }, { status: 503, headers });
	const outcome = await repos.accountDeletions.finishPending();
	return json(outcome, { status: outcome.pending > 0 ? 503 : 200, headers });
};
