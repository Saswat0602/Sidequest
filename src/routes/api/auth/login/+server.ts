import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	enforceRateLimit,
	getHashedClientKey,
	RATE_LIMIT_POLICIES
} from '#lib/server/auth/rate-limit.js';
import { parseAuthCredentials, readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { setSessionCookie } from '#lib/server/auth/session-cookie.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { loginLocalUser } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline.' }, { status: 503 });
	}

	const clientKey = getHashedClientKey(getClientAddress, repos.config.sessionSecret);
	const limited = await enforceRateLimit({
		rateLimiter: repos.rateLimits,
		policy: RATE_LIMIT_POLICIES.authLogin,
		subjectKey: clientKey
	});
	if (limited) return limited;

	const creds = parseAuthCredentials(await readJsonRecord(request));
	if (!creds) {
		return json({ error: 'Invalid login payload.' }, { status: 400 });
	}

	const result = await loginLocalUser(repos.users, creds.handle, creds.password);
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	setSessionCookie(
		cookies,
		result.sessionToken,
		repos.config.sessionSecret,
		url.protocol === 'https:'
	);
	return json({ user: result.user });
};
