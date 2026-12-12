import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { enforceRateLimit, RATE_LIMIT_POLICIES } from '#lib/server/auth/rate-limit.js';
import { MAX_SCORE_BODY_BYTES, readBoundedJsonBody } from '#lib/server/auth/request-helpers.js';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { resolveAvailableGamePlugin } from '#lib/server/games/availability.js';
import {
	queryUnifiedGameLeaderboard,
	submitUnifiedGameScore
} from '#lib/server/services/game-sync-service.js';
import { validateGameLeaderboardQuery } from '#lib/server/services/game-sync-validation.js';

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const resolved = await resolveAvailableGamePlugin(params.slug);
	if (!resolved.ok) {
		return json(
			{ error: resolved.error },
			{ status: resolved.status, headers: { 'Cache-Control': 'no-store' } }
		);
	}

	const query = validateGameLeaderboardQuery(url.searchParams);
	if (!query.ok) {
		return json({ error: query.error }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, entries: [] }, { headers: { 'Cache-Control': 'no-store' } });
	}

	const includePlayer = query.data.includeMe && Boolean(locals?.user);
	const result = await queryUnifiedGameLeaderboard({
		gamesRepo: repos.games,
		gameSlug: params.slug,
		boardKey: query.data.boardKey,
		period: query.data.period,
		limit: query.data.limit,
		cursor: query.data.cursor,
		playerUserId: includePlayer ? locals.user?.id : null
	});

	return json(
		{
			online: true,
			gameSlug: params.slug,
			boardKey: query.data.boardKey,
			period: query.data.period,
			...result
		},
		{
			headers: {
				'Cache-Control': includePlayer
					? 'private, no-store'
					: 'public, s-maxage=15, stale-while-revalidate=60'
			}
		}
	);
};

export const POST: RequestHandler = async ({ request, locals, params }) => {
	const resolved = await resolveAvailableGamePlugin(params.slug);
	if (!resolved.ok) {
		return json({ error: resolved.error }, { status: resolved.status });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, error: 'Database offline.' }, { status: 503 });
	}
	if (!locals.user) {
		return json({ error: 'Sign in to submit scores.' }, { status: 401 });
	}

	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.gameScore,
		subjectKey: locals.user.id
	});
	if (limited) return limited;

	const expectedUserId = request.headers.get('X-Sidequest-Account');
	if (expectedUserId !== null && expectedUserId !== locals.user.id) {
		return json({ error: 'Sign in to the original account to sync this score.' }, { status: 403 });
	}

	const bodyResult = await readBoundedJsonBody(request, MAX_SCORE_BODY_BYTES);
	if (!bodyResult.ok) {
		return json({ error: bodyResult.error }, { status: bodyResult.status });
	}

	const res = await submitUnifiedGameScore(
		repos.games,
		repos.globalLeaderboard,
		locals.user,
		params.slug,
		bodyResult.parsed,
		{
			secret: getServerConfig().sessionSecret,
			requireRunToken: true,
			runTokenRepo: repos.runTokens
		}
	);
	if (!res.ok) {
		return json({ error: res.error }, { status: res.status });
	}

	return json({ online: true, isNewBest: res.isNewBest, entries: res.rows });
};
