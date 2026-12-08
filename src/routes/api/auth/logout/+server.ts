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
	clearSessionCookie(cookies, url.protocol === 'https:');

	if (rawToken) {
		const repos = await getServerRepositories();
		if (repos) {
			await revokeSessionToken(repos.users, rawToken);
		}
	}

	return json({ ok: true });
};
