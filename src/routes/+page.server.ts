import type { PageServerLoad } from './$types';
import { SESSION_COOKIE_NAME } from '#lib/server/auth/session-cookie.js';

export const load: PageServerLoad = ({ cookies, locals, setHeaders }) => {
	const isAnonymous = !cookies.get(SESSION_COOKIE_NAME) && !locals.user;
	setHeaders({
		Vary: 'Cookie',
		'Cache-Control': isAnonymous
			? 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
			: 'private, no-store'
	});
	return {};
};
