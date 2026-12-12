import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerRepositories } from '#lib/server/db/container.js';
import { queryGlobalLeaderboard } from '#lib/server/services/game-sync-service.js';
import { validateGlobalLeaderboardQuery } from '#lib/server/services/game-sync-validation.js';

export const GET: RequestHandler = async ({ url, locals }) => {
	const query = validateGlobalLeaderboardQuery(url.searchParams);
	if (!query.ok) {
		return json({ error: query.error }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, entries: [] }, { headers: { 'Cache-Control': 'no-store' } });
	}

	const includePlayer = query.data.includeMe && Boolean(locals?.user);
	const result = await queryGlobalLeaderboard({
		globalRepo: repos.globalLeaderboard,
		limit: query.data.limit,
		cursor: query.data.cursor,
		playerUserId: includePlayer ? locals.user?.id : null
	});

	return json(
		{ online: true, ...result },
		{
			headers: {
				'Cache-Control': includePlayer
					? 'private, no-store'
					: 'public, s-maxage=15, stale-while-revalidate=60'
			}
		}
	);
};
