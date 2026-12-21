import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { clearSessionCookie } from '#lib/server/auth/session-cookie.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { deleteUserAccount } from '#lib/server/services/profile-service.js';

export const DELETE: RequestHandler = async ({ locals, request, cookies, url }) => {
	if (!locals.user) {
		return json({ error: 'Sign in required.' }, { status: 401 });
	}

	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database service is temporarily unavailable.' }, { status: 503 });
	}

	const body = await readJsonRecord(request);
	const confirmHandle = typeof body?.confirmHandle === 'string' ? body.confirmHandle : undefined;

	const result = await deleteUserAccount({
		userRepo: repos.users,
		profileRepo: repos.profiles,
		userId: locals.user.id,
		confirmHandle
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	clearSessionCookie(cookies, url.protocol === 'https:');
	return json({ ok: true, deleted: result.deleted }, { status: result.deleted ? 200 : 202 });
};
