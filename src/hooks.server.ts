import { randomUUID } from 'node:crypto';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { readSessionTokenFromCookies } from '#lib/server/auth/session-cookie.js';
import {
	getServerConfig,
	isGoogleOAuthConfigured,
	isMongoConfigured
} from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { reportServerError } from '#lib/server/observability/error-reporter.js';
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

// A slow warm connection must not hold up a local game launch.
async function readSession(token: string) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<undefined>((resolve) => {
		timer = setTimeout(() => resolve(undefined), 2000);
	});
	const lookup = async () => {
		const repos = await getServerRepositories();
		if (!repos) return undefined;
		return resolveUserBySessionToken(repos.users, token);
	};
	try {
		return await Promise.race([lookup(), deadline]);
	} catch {
		return undefined;
	} finally {
		clearTimeout(timer);
	}
}

function sessionUnavailable() {
	return Response.json(
		{ online: false, retryable: true, error: 'Session service unavailable. Please retry.' },
		{
			status: 503,
			headers: { 'Cache-Control': 'no-store', 'Retry-After': '5' }
		}
	);
}

export const handle: Handle = async ({ event, resolve }) => {
	const config = getServerConfig();
	event.locals.user = null;
	event.locals.googleEnabled = isGoogleOAuthConfigured(config);
	event.locals.dbOnline = isMongoConfigured(config);

	if (event.locals.dbOnline) {
		const rawToken = readSessionTokenFromCookies(event.cookies, config.sessionSecret);
		if (rawToken) {
			const session = await readSession(rawToken);
			event.locals.dbOnline = session !== undefined;
			event.locals.user = session ?? null;
		}
	}

	const path = event.url.pathname;
	const needsSession =
		path.startsWith('/api/') &&
		(path.startsWith('/api/account') ||
			path.startsWith('/api/auth/') ||
			path.startsWith('/api/games/') ||
			event.url.searchParams.get('includeMe') === '1');
	const unavailable = isMongoConfigured(config) && !event.locals.dbOnline;
	const response = unavailable && needsSession ? sessionUnavailable() : await resolve(event);
	return applySecurityHeaders(
		response,
		event.url.pathname,
		event.url.protocol,
		event.request.headers.get('x-forwarded-proto')
	);
};

export const handleError: HandleServerError = ({ kind, error, event }) => {
	const errorId = randomUUID();
	if (kind !== 'framework') {
		reportServerError({
			errorId,
			kind,
			method: event.request.method,
			path: event.url.pathname,
			error,
			config: getServerConfig()
		});
	}

	return {
		message: kind === 'framework' ? 'Request failed.' : 'An unexpected server error occurred.'
	};
};
