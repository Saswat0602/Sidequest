import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerRepositories } from '#lib/server/db/container.js';
import { fetchAccountOverview } from '#lib/server/services/game-sync-service.js';

export const GET: RequestHandler = async ({ locals }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({
			online: false,
			user: null,
			summaries: {},
			globalPoints: 0
		});
	}

	if (!locals.user) {
		return json({
			online: true,
			user: null,
			summaries: {},
			globalPoints: 0
		});
	}

	const overview = await fetchAccountOverview(repos.games, repos.globalLeaderboard, locals.user);
	return json(overview);
};

