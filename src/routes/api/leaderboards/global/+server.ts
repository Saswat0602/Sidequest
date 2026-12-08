import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerRepositories } from '#lib/server/db/container.js';

export const GET: RequestHandler = async ({ url }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, entries: [] });
	}

	const rawLimit = Number(url.searchParams.get('limit') ?? '20');
	const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 20;
	const entries = await repos.globalLeaderboard.getTopRankings(limit);
	return json({ online: true, entries });
};
