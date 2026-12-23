import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	clearSessionCookie,
	readSessionTokenFromCookies
} from '#lib/server/auth/session-cookie.js';
import { getServerConfig } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { revokeSessionToken } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ cookies, url }) => {
	const config = getServerConfig();
	const rawToken = readSessionTokenFromCookies(cookies, config.sessionSecret);
	if (rawToken && config.mongoUri) {
		const repos = await getServerRepositories();
		const revoked =
			repos &&
			(await revokeSessionToken(repos.users, rawToken).then(
				() => true,
				() => false
			));
		if (!revoked)
			return json(
				{ error: 'Sign out temporarily unavailable.', retryable: true },
				{ status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } }
			);
	}
	clearSessionCookie(cookies, url.protocol === 'https:');
	return json({ ok: true });
};
