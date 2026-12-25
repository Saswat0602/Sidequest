import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { enforceRateLimit, RATE_LIMIT_POLICIES } from '#lib/server/auth/rate-limit.js';
import { MAX_SCORE_BODY_BYTES, readBoundedJsonBody } from '#lib/server/auth/request-helpers.js';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { checkGameApiAvailability } from '#lib/server/games/availability.js';
import { InactiveAccountError } from '#lib/server/repositories/types.js';
import { queryUnifiedGameLeaderboard } from '#lib/server/services/game-sync-service.js';
import { validateGameLeaderboardQuery } from '#lib/server/services/game-sync-validation.js';
import { submitScoreTransaction } from '#lib/server/services/score-submission-service.js';

function rejectedScore(error: string, status: number, retryable: boolean): Response {
	return json({ error, retryable }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const resolved = await checkGameApiAvailability(params.slug);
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

	const { includeMe } = query.data;
	const result = await queryUnifiedGameLeaderboard({
		gamesRepo: repos.games,
		gameSlug: params.slug,
		boardKey: query.data.boardKey,
		period: query.data.period,
		limit: query.data.limit,
		cursor: query.data.cursor,
		playerUserId: includeMe ? locals?.user?.id : null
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
				'Cache-Control': includeMe
					? 'private, no-store'
					: 'public, s-maxage=15, stale-while-revalidate=60'
			}
		}
	);
};

export const POST: RequestHandler = async ({ request, locals, params }) => {
	const resolved = await checkGameApiAvailability(params.slug);
	if (!resolved.ok) {
		return rejectedScore(resolved.error, resolved.status, resolved.status === 503);
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ online: false, error: 'Database offline.', retryable: true }, { status: 503 });
	}
	if (!locals.user) {
		return rejectedScore('Sign in to submit scores.', 401, true);
	}
	const expectedUserId = request.headers.get('X-Sidequest-Account');
	if (expectedUserId !== null && expectedUserId !== locals.user.id) {
		return rejectedScore('Sign in to the original account to sync this score.', 403, true);
	}

	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.gameScore,
		subjectKey: locals.user.id
	});
	if (limited) return limited;

	const bodyResult = await readBoundedJsonBody(request, MAX_SCORE_BODY_BYTES);
	if (!bodyResult.ok) {
		return rejectedScore(bodyResult.error, bodyResult.status, false);
	}

	const res = await submitScoreTransaction({
		transactions: repos.scoreTransactions,
		games: repos.games,
		user: locals.user,
		gameSlug: params.slug,
		submission: bodyResult.parsed,
		antiCheat: {
			secret: getServerConfig().sessionSecret,
			requireRunToken: true
		}
	}).catch((error: unknown) => {
		if (error instanceof InactiveAccountError)
			return { ok: false, status: 401, error: error.message, retryable: true } as const;
		throw error;
	});
	if (!res.ok) {
		return rejectedScore(res.error, res.status, res.retryable ?? res.status === 409);
	}

	return json({
		online: true,
		isNewBest: res.isNewBest,
		entries: res.rows,
		...(res.rewards ? { rewards: res.rewards } : {})
	});
};
