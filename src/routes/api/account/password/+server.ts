import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { setSessionCookie } from '#lib/server/auth/session-cookie.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { updateAccountPassword } from '#lib/server/services/profile-service.js';

export const PUT: RequestHandler = async ({ locals, request, cookies, url }) => {
	if (!locals.user) {
		return json({ error: 'Sign in required.' }, { status: 401 });
	}
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database service is temporarily unavailable.' }, { status: 503 });
	}

	const body = await readJsonRecord(request);
	if (!body || typeof body.newPassword !== 'string') {
		return json({ error: 'Enter a valid new password.' }, { status: 400 });
	}

	const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
	const result = await updateAccountPassword({
		userRepo: repos.users,
		profileRepo: repos.profiles,
		userId: locals.user.id,
		currentPassword,
		newPassword: body.newPassword
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	setSessionCookie(
		cookies,
		result.sessionToken,
		repos.config.sessionSecret,
		url.protocol === 'https:'
	);
	return json({ ok: true });
};
