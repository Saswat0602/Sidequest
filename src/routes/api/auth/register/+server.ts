import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseAuthCredentials, readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { setSessionCookie } from '#lib/server/auth/session-cookie.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { registerLocalUser } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request, cookies, url }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline. Configure MONGODB_URI in .env.' }, { status: 503 });
	}

	const rawBody = await readJsonRecord(request);
	const creds = parseAuthCredentials(rawBody);
	if (!creds) {
		return json({ error: 'Invalid registration payload.' }, { status: 400 });
	}

	const emailInput = typeof rawBody?.email === 'string' ? rawBody.email : undefined;
	const result = await registerLocalUser(repos.users, creds.handle, creds.password, {
		emailInput,
		config: repos.config,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		origin: url.origin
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
