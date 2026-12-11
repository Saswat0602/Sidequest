import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	enforceRateLimit,
	getHashedClientKey,
	RATE_LIMIT_POLICIES
} from '#lib/server/auth/rate-limit.js';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { confirmPasswordResetToken } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline.' }, { status: 503 });
	}

	const clientKey = getHashedClientKey(getClientAddress, repos.config.sessionSecret);
	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.authRecovery,
		subjectKey: clientKey
	});
	if (limited) return limited;

	const body = await readJsonRecord(request);
	const rawToken = typeof body?.token === 'string' ? body.token : '';
	const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
	const result = await confirmPasswordResetToken({
		userRepo: repos.users,
		profileRepo: repos.profiles,
		tokenRepo: repos.authTokens,
		rawToken,
		newPassword
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	return json({ ok: true });
};
