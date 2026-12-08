import type { Handle } from '@sveltejs/kit/hooks';
import { readSessionTokenFromCookies } from '#lib/server/auth/session-cookie.js';
import { getServerConfig, isGoogleOAuthConfigured } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { resolveUserBySessionToken } from '#lib/server/services/auth-service.js';

export const handle: Handle = async ({ event, resolve }) => {
	const config = getServerConfig();
	event.locals.user = null;
	event.locals.googleEnabled = isGoogleOAuthConfigured(config);

	const repos = await getServerRepositories();
	event.locals.dbOnline = repos !== null;

	if (repos) {
		const rawToken = readSessionTokenFromCookies(event.cookies, config.sessionSecret);
		if (rawToken) {
			event.locals.user = await resolveUserBySessionToken(repos.users, rawToken);
		}
	}

	return resolve(event);
};
