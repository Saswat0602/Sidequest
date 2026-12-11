import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from './$types';
import { exchangeGoogleCodeForProfile } from '#lib/server/auth/google.js';
import { sanitizeRedirectPath } from '#lib/server/auth/request-helpers.js';
import { readAndClearOAuthStateCookie, setSessionCookie } from '#lib/server/auth/session-cookie.js';
import { getServerConfig, isGoogleOAuthConfigured } from '#lib/server/config/env.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { authenticateGoogleProfile } from '#lib/server/services/auth-service.js';

function redirectResponse(location: string): Response {
	return new Response(null, { status: 302, headers: { Location: location } });
}

function tokensMatch(a: string, b: string): boolean {
	const bufA = Buffer.from(a, 'utf8');
	const bufB = Buffer.from(b, 'utf8');
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}

export const GET: RequestHandler = async ({ cookies, url }) => {
	const config = getServerConfig();
	const oauthCookie = readAndClearOAuthStateCookie(
		cookies,
		config.sessionSecret,
		url.protocol === 'https:'
	);
	const safeNext = sanitizeRedirectPath(oauthCookie?.next);

	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	if (!oauthCookie || !code || !state || !tokensMatch(state, oauthCookie.state)) {
		return redirectResponse('/?auth_error=oauth_state_invalid');
	}

	if (!isGoogleOAuthConfigured(config)) {
		return redirectResponse('/?auth_error=google_unavailable');
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return redirectResponse('/?auth_error=db_offline');
	}

	const profile = await exchangeGoogleCodeForProfile(
		config,
		url.origin,
		code,
		oauthCookie.verifier
	);
	if (!profile) {
		return redirectResponse('/?auth_error=google_exchange_failed');
	}

	const result = await authenticateGoogleProfile(repos.users, profile, config, {
		consentAccepted: oauthCookie.consentAccepted === true
	});
	if (!result.ok) {
		const errorCode =
			result.status === 409
				? 'email_unverified_conflict'
				: result.status === 400
					? 'consent_required'
					: 'google_unverified';
		return redirectResponse(`/?auth_error=${errorCode}`);
	}

	setSessionCookie(
		cookies,
		result.sessionToken,
		repos.config.sessionSecret,
		url.protocol === 'https:'
	);
	return redirectResponse(safeNext);
};
