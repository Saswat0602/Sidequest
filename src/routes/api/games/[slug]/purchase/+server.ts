import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { enforceRateLimit, RATE_LIMIT_POLICIES } from '#lib/server/auth/rate-limit.js';
import { MAX_SCORE_BODY_BYTES, readBoundedJsonBody } from '#lib/server/auth/request-helpers.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { checkGameApiAvailability } from '#lib/server/games/availability.js';
import { InactiveAccountError } from '#lib/server/repositories/types.js';
import { executeGamePurchase } from '#lib/server/services/game-economy-service.js';

function rejectedPurchase(error: string, status: number): Response {
	return json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export const POST: RequestHandler = async ({ request, locals, params }) => {
	const resolved = await checkGameApiAvailability(params.slug);
	if (!resolved.ok) {
		return rejectedPurchase(resolved.error, resolved.status);
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return rejectedPurchase('Database offline. Connect to spend Credits.', 503);
	}
	if (!locals.user) {
		return rejectedPurchase('Sign in to spend persistent Credits.', 401);
	}
	const expectedUserId = request.headers.get('X-Sidequest-Account');
	if (expectedUserId !== null && expectedUserId !== locals.user.id) {
		return rejectedPurchase('Sign in to the original account to complete this purchase.', 403);
	}

	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.gamePurchase,
		subjectKey: locals.user.id
	});
	if (limited) return limited;

	const bodyResult = await readBoundedJsonBody(request, MAX_SCORE_BODY_BYTES);
	if (!bodyResult.ok) {
		return rejectedPurchase(bodyResult.error, bodyResult.status);
	}

	const user = locals.user;
	const res = await repos
		.writeGameState(user.id, (gamesRepo) =>
			executeGamePurchase({
				gamesRepo,
				userId: user.id,
				slug: params.slug,
				rawRequest: bodyResult.parsed
			})
		)
		.catch((error: unknown) => {
			if (error instanceof InactiveAccountError) {
				return { ok: false, status: 401, error: error.message } as const;
			}
			throw error;
		});

	if (!res.ok) {
		return rejectedPurchase(res.error, res.status);
	}

	return json(
		{ ok: true, online: true, purchase: res.data },
		{ headers: { 'Cache-Control': 'no-store' } }
	);
};
