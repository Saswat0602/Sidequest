import { randomUUID } from 'node:crypto';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { readSessionTokenFromCookies } from '#lib/server/auth/session-cookie.js';
import {
	getServerConfig,
	isGoogleOAuthConfigured,
	isMongoConfigured
} from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { resolveUserBySessionToken } from '#lib/server/services/auth-service.js';

export const handle: Handle = async ({ event, resolve }) => {
	const config = getServerConfig();
	event.locals.user = null;
	event.locals.googleEnabled = isGoogleOAuthConfigured(config);
	event.locals.dbOnline = isMongoConfigured(config);

	if (event.locals.dbOnline) {
		const rawToken = readSessionTokenFromCookies(event.cookies, config.sessionSecret);
		if (rawToken) {
			const repos = await getServerRepositories();
			event.locals.dbOnline = repos !== null;
			if (repos) {
				event.locals.user = await resolveUserBySessionToken(repos.users, rawToken);
			}
		}
	}

	return resolve(event);
};

function getSafeErrorName(error: unknown): string {
	if (error instanceof Error) return error.name;
	if (
		typeof error === 'object' &&
		error !== null &&
		'status' in error &&
		typeof error.status === 'number'
	) {
		return `HttpError(${error.status})`;
	}
	return 'UnknownError';
}

export const handleError: HandleServerError = ({ kind, error, event }) => {
	const errorId = randomUUID();
	if (kind !== 'framework') {
		console.error('[SideQuest ServerError]', {
			errorId,
			kind,
			method: event.request.method,
			path: event.url.pathname,
			errorType: getSafeErrorName(error)
		});
	}

	return {
		message: kind === 'framework' ? 'Request failed.' : 'An unexpected server error occurred.'
	};
};
