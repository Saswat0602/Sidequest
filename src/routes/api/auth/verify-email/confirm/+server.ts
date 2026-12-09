import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { confirmEmailVerificationToken } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline. Configure MONGODB_URI in .env.' }, { status: 503 });
	}

	const body = await readJsonRecord(request);
	const rawToken = typeof body?.token === 'string' ? body.token : '';
	const result = await confirmEmailVerificationToken({
		profileRepo: repos.profiles,
		tokenRepo: repos.authTokens,
		rawToken
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: 400 });
	}

	return json({ ok: true, handle: result.handle });
};
