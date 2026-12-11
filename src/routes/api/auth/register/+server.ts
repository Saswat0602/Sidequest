import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	enforceRateLimit,
	extractTurnstileToken,
	getHashedClientKey,
	RATE_LIMIT_POLICIES,
	verifyTurnstileToken
} from '#lib/server/auth/rate-limit.js';
import { parseAuthCredentials, readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { setSessionCookie } from '#lib/server/auth/session-cookie.js';
import { resolveTrustedAppOrigin } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { registerLocalUser } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline.' }, { status: 503 });
	}

	const clientKey = getHashedClientKey(getClientAddress, repos.config.sessionSecret);
	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.authRegister,
		subjectKey: clientKey
	});
	if (limited) return limited;

	const rawBody = await readJsonRecord(request);
	const turnstile = await verifyTurnstileToken({
		secretKey: repos.config.turnstileSecretKey,
		token: extractTurnstileToken(request, rawBody),
		remoteIp: getClientAddress()
	});
	if (!turnstile.ok) return turnstile.response;

	const creds = parseAuthCredentials(rawBody);
	if (!creds) {
		return json({ error: 'Invalid registration payload.' }, { status: 400 });
	}

	const emailInput = typeof rawBody?.email === 'string' ? rawBody.email : undefined;
	const ageConfirmed = rawBody?.ageConfirmed === true;
	const termsAccepted = rawBody?.termsAccepted === true;
	const result = await registerLocalUser(repos.users, creds.handle, creds.password, {
		emailInput,
		ageConfirmed,
		termsAccepted,
		config: repos.config,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		origin: resolveTrustedAppOrigin(repos.config, url.origin)
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	setSessionCookie(
		cookies,
		result.sessionToken,
		repos.config.sessionSecret,
		url.protocol === 'https:'
	);
	return json({ user: result.user }, { status: 201 });
};
