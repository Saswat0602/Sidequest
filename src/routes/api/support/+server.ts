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
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { submitSupportTicket } from '#lib/server/services/support-service.js';

export const POST: RequestHandler = async ({ locals, request, getClientAddress }) => {
	const body = await readJsonRecord(request);
	const repos = await getServerRepositories();
	const config = repos?.config ?? getServerConfig();

	const subjectKey = locals.user?.id ?? getHashedClientKey(getClientAddress, config.sessionSecret);
	const limited = await enforceRateLimit({
		rateLimiter: repos?.rateLimits,
		policy: RATE_LIMIT_POLICIES.supportTicket,
		subjectKey
	});
	if (limited) return limited;

	const turnstile = await verifyTurnstileToken({
		secretKey: config.turnstileSecretKey,
		token: extractTurnstileToken(request, body),
		remoteIp: getClientAddress()
	});
	if (!turnstile.ok) return turnstile.response;

	const result = await submitSupportTicket({
		supportRepo: repos?.support ?? null,
		mailer: createSmtpMailer(config),
		config,
		user: locals.user,
		body
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	return json(
		{
			ok: true,
			ticketId: result.ticketId,
			mailSent: result.mailSent,
			persisted: result.persisted
		},
		{ status: 201 }
	);
};
