import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { sendVerificationForUser } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) {
		return json({ error: 'Sign in required.' }, { status: 401 });
	}
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline. Configure MONGODB_URI in .env.' }, { status: 503 });
	}

	const result = await sendVerificationForUser({
		userRepo: repos.users,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		config: repos.config,
		userId: locals.user.id,
		origin: url.origin
	});
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}

	return json({ ok: true, sent: result.sent });
};
