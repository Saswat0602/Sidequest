import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	enforceRateLimit,
	getHashedClientKey,
	RATE_LIMIT_POLICIES
} from '#lib/server/auth/rate-limit.js';
import { resolveTrustedAppOrigin } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { sendVerificationForUser } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ locals, url, getClientAddress }) => {
	if (!locals.user) {
		return json({ error: 'Sign in required.' }, { status: 401 });
	}
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline.' }, { status: 503 });
	}

	const clientKey = `${locals.user.id}:${getHashedClientKey(getClientAddress, repos.config.sessionSecret)}`;
	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.authRecovery,
		subjectKey: clientKey
	});
	if (limited) return limited;

	const result = await sendVerificationForUser({
		userRepo: repos.users,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		config: repos.config,
		userId: locals.user.id,
		origin: resolveTrustedAppOrigin(repos.config, url.origin)
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	return json({ ok: true, sent: result.sent });
};
