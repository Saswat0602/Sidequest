import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJsonRecord } from '#lib/server/auth/request-helpers.js';
import { getServerRepositories } from '#lib/server/db/container.js';
import { createSmtpMailer } from '#lib/server/email/mailer.js';
import { requestPasswordResetForIdentifier } from '#lib/server/services/auth-service.js';

export const POST: RequestHandler = async ({ request, url }) => {
	const repos = await getServerRepositories();
	if (!repos) {
		return json({ error: 'Database offline. Configure MONGODB_URI in .env.' }, { status: 503 });
	}

	const body = await readJsonRecord(request);
	const identifier = typeof body?.identifier === 'string' ? body.identifier : '';
	if (!identifier.trim()) {
		return json({ error: 'Enter your handle or email address.' }, { status: 400 });
	}

	await requestPasswordResetForIdentifier({
		userRepo: repos.users,
		tokenRepo: repos.authTokens,
		mailer: createSmtpMailer(repos.config),
		config: repos.config,
		identifier,
		origin: url.origin
	});

	return json({
		ok: true,
		message: 'If an account with a verified or linked email exists, a reset link has been sent.'
	});
};
