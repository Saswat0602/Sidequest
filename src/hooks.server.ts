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

function resolveReferrerPolicy(pathname: string): string {
	if (
		pathname.startsWith('/reset-password') ||
		pathname.startsWith('/verify-email') ||
		pathname.startsWith('/api/auth/google/callback')
	) {
		return 'no-referrer';
	}
	return 'strict-origin-when-cross-origin';
}

function applySecurityHeaders(
	response: Response,
	pathname: string,
	urlProtocol: string,
	forwardedProto: string | null
): Response {
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', resolveReferrerPolicy(pathname));
	response.headers.set(
		'Permissions-Policy',
		'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
	);
	if (urlProtocol === 'https:' || forwardedProto === 'https') {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
	return response;
}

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

	const response = await resolve(event);
	return applySecurityHeaders(
		response,
		event.url.pathname,
		event.url.protocol,
		event.request.headers.get('x-forwarded-proto')
	);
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
