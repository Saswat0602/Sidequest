import type { Cookies } from '@sveltejs/kit';
import { signCookieValue, verifySignedCookieValue } from '#lib/server/auth/crypto.js';

export const SESSION_COOKIE_NAME = 'sq_session';
export const OAUTH_COOKIE_NAME = 'sq_oauth';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface OAuthStatePayload {
	readonly state: string;
	readonly verifier: string;
	readonly next: string;
	readonly consentAccepted?: boolean;
}

export function setSessionCookie(
	cookies: Cookies,
	rawToken: string,
	secret: string,
	isHttps: boolean
): void {
	const signed = signCookieValue(rawToken, secret);
	cookies.set(SESSION_COOKIE_NAME, signed, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps,
		maxAge: SESSION_TTL_SECONDS
	});
}

export function readSessionTokenFromCookies(cookies: Cookies, secret: string): string | null {
	const raw = cookies.get(SESSION_COOKIE_NAME);
	if (!raw) return null;
	return verifySignedCookieValue(raw, secret);
}

export function clearSessionCookie(cookies: Cookies, isHttps: boolean): void {
	cookies.delete(SESSION_COOKIE_NAME, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps
	});
}

export function setOAuthStateCookie(
	cookies: Cookies,
	payload: OAuthStatePayload,
	secret: string,
	isHttps: boolean
): void {
	const signed = signCookieValue(JSON.stringify(payload), secret);
	cookies.set(OAUTH_COOKIE_NAME, signed, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps,
		maxAge: 600
	});
}

export function readAndClearOAuthStateCookie(
	cookies: Cookies,
	secret: string,
	isHttps: boolean
): OAuthStatePayload | null {
	const raw = cookies.get(OAUTH_COOKIE_NAME);
	cookies.delete(OAUTH_COOKIE_NAME, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps
	});
	if (!raw) return null;

	const json = verifySignedCookieValue(raw, secret);
	if (!json) return null;
	try {
		const parsed: unknown = JSON.parse(json);
		if (
			typeof parsed === 'object' &&
			parsed !== null &&
			'state' in parsed &&
			'verifier' in parsed &&
			'next' in parsed &&
			typeof parsed.state === 'string' &&
			typeof parsed.verifier === 'string' &&
			typeof parsed.next === 'string'
		) {
			const consentAccepted = 'consentAccepted' in parsed && parsed.consentAccepted === true;
			return {
				state: parsed.state,
				verifier: parsed.verifier,
				next: parsed.next,
				...(consentAccepted ? { consentAccepted: true } : {})
			};
		}
		return null;
	} catch {
		return null;
	}
}
