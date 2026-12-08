import type { ServerAuthConfig } from '#lib/server/config/env.js';

export interface GoogleUserProfile {
	readonly sub: string;
	readonly email: string;
	readonly emailVerified: boolean;
	readonly name: string;
}

export function buildGoogleCallbackUrl(origin: string): string {
	return `${origin}/api/auth/google/callback`;
}

export function buildGoogleAuthorizeUrl(
	config: ServerAuthConfig,
	origin: string,
	state: string,
	codeChallenge: string
): string {
	const params = new URLSearchParams({
		client_id: config.googleClientId,
		redirect_uri: buildGoogleCallbackUrl(origin),
		response_type: 'code',
		scope: 'openid email profile',
		state,
		code_challenge: codeChallenge,
		code_challenge_method: 'S256',
		prompt: 'select_account'
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCodeForProfile(
	config: ServerAuthConfig,
	origin: string,
	code: string,
	codeVerifier: string
): Promise<GoogleUserProfile | null> {
	const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			code,
			client_id: config.googleClientId,
			client_secret: config.googleClientSecret,
			redirect_uri: buildGoogleCallbackUrl(origin),
			grant_type: 'authorization_code',
			code_verifier: codeVerifier
		})
	});
	if (!tokenRes.ok) return null;

	const tokenJson: unknown = await tokenRes.json();
	if (
		typeof tokenJson !== 'object' ||
		tokenJson === null ||
		!('access_token' in tokenJson) ||
		typeof tokenJson.access_token !== 'string'
	) {
		return null;
	}

	const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
		headers: { Authorization: `Bearer ${tokenJson.access_token}` }
	});
	if (!userRes.ok) return null;

	const profileJson: unknown = await userRes.json();
	if (typeof profileJson !== 'object' || profileJson === null) return null;

	const rec = profileJson as Record<string, unknown>;
	if (typeof rec.sub !== 'string' || typeof rec.email !== 'string') {
		return null;
	}

	return {
		sub: rec.sub,
		email: rec.email.trim().toLowerCase(),
		emailVerified: rec.email_verified === true,
		name: typeof rec.name === 'string' ? rec.name.trim() : rec.email.split('@')[0]
	};
}
