import type { RequestHandler } from './$types';
import { generateOpaqueToken, generatePkcePair } from '#lib/server/auth/crypto.js';
import { buildGoogleAuthorizeUrl } from '#lib/server/auth/google.js';
import { setOAuthStateCookie } from '#lib/server/auth/session-cookie.js';
import {
	getServerConfig,
	isGoogleOAuthConfigured,
	isMongoConfigured
} from '#lib/server/config/env.js';

function redirectResponse(location: string): Response {
	return new Response(null, { status: 302, headers: { Location: location } });
}

export const GET: RequestHandler = ({ cookies, url }) => {
	const config = getServerConfig();
	if (!isGoogleOAuthConfigured(config) || !isMongoConfigured(config)) {
		return redirectResponse('/?auth_error=google_unavailable');
	}

	const rawNext = url.searchParams.get('next') ?? '/';
	const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
	const state = generateOpaqueToken();
	const pkce = generatePkcePair();

	setOAuthStateCookie(
		cookies,
		{ state, verifier: pkce.verifier, next: safeNext },
		config.sessionSecret,
		url.protocol === 'https:'
	);

	const authorizeUrl = buildGoogleAuthorizeUrl(config, url.origin, state, pkce.challenge);
	return redirectResponse(authorizeUrl);
};
