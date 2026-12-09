import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { getGameServerPlugin } from '#lib/server/games/registry.js';
import { submitUnifiedGameScore } from '#lib/server/services/game-sync-service.js';

export const GET: RequestHandler = async ({ params, url }) => {
	const plugin = getGameServerPlugin(params.slug);
	if (!plugin) {
		return json({ error: 'Unknown game slug.' }, { status: 404 });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, entries: [] });
	}

	const boardKey = (url.searchParams.get('boardKey') ?? 'default').trim();
	const rawLimit = Number(url.searchParams.get('limit') ?? '15');
	const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 15;

	const entries = await repos.games.getLeaderboard(params.slug, boardKey, limit);
	return json({ online: true, gameSlug: params.slug, boardKey, entries });
};

export const POST: RequestHandler = async ({ request, locals, params }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, error: 'Database offline.' }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Sign in to submit scores.' }, { status: 401 });
	}

	const expectedUserId = request.headers.get('X-Sidequest-Account');
	if (expectedUserId !== null && expectedUserId !== locals.user.id) {
		return json({ error: 'Sign in to the original account to sync this score.' }, { status: 403 });
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON payload.' }, { status: 400 });
	}

	const res = await submitUnifiedGameScore(
		repos.games,
		repos.globalLeaderboard,
		locals.user,
		params.slug,
		body,
		{ secret: getServerConfig().sessionSecret, requireRunToken: true }
	);
	if (!res.ok) {
		return json({ error: res.error }, { status: res.status });
	}

	return json({ online: true, isNewBest: res.isNewBest, entries: res.rows });
};
