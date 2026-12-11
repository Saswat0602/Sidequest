import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	enforceRateLimit,
	extractTurnstileToken,
	getHashedClientKey,
	RATE_LIMIT_POLICIES,
	verifyTurnstileToken
} from '#lib/server/auth/rate-limit.js';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { resolveTrustedAppOrigin } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { requestPasswordResetForIdentifier } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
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
	const turnstile = await verifyTurnstileToken({
		secretKey: repos.config.turnstileSecretKey,
		token: extractTurnstileToken(request, body),
		remoteIp: getClientAddress()
	});
	if (!turnstile.ok) return turnstile.response;

	const identifier = typeof body?.identifier === 'string' ? body.identifier : '';
	if (!identifier.trim()) {
		return json({ error: 'Enter your handle or email address.' }, { status: 400 });
	}

	await requestPasswordResetForIdentifier({
		userRepo: repos.users,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		config: repos.config,
		identifier,
		origin: resolveTrustedAppOrigin(repos.config, url.origin)
	});

	return json({
		ok: true,
		message: 'If an account with a verified or linked email exists, a reset link has been sent.'
	});
};
